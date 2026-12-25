import { and, desc, eq, inArray } from "drizzle-orm";
import type { Conexao } from "../../db";
import { chamados, usuarios } from "../../db/schema";
import type { NovoChamado, Status, Usuario } from "./regras";

// Solicitante só alcança os próprios chamados; os outros perfis alcançam todos. Vale em toda consulta de chamados.
const visiveisPara = (usuario: Usuario) =>
  usuario.perfil === "solicitante" ? eq(chamados.usuarioId, usuario.id) : undefined;

const consulta = (db: Conexao) =>
  db
    .select({
      id: chamados.id,
      titulo: chamados.titulo,
      descricao: chamados.descricao,
      status: chamados.status,
      dataCriacao: chamados.dataCriacao,
      usuario: { id: usuarios.id, nome: usuarios.nome },
    })
    .from(chamados)
    .innerJoin(usuarios, eq(usuarios.id, chamados.usuarioId));

export const listar = (db: Conexao, usuario: Usuario) =>
  consulta(db).where(visiveisPara(usuario)).orderBy(desc(chamados.id));

export async function buscarPorId(db: Conexao, usuario: Usuario, id: number) {
  const [chamado] = await consulta(db).where(and(eq(chamados.id, id), visiveisPara(usuario)));
  return chamado;
}

// Só acha entre os que a própria pessoa abriu.
export async function buscarPorChave(db: Conexao, usuario: Usuario, chave: string) {
  const [chamado] = await consulta(db).where(and(eq(chamados.usuarioId, usuario.id), eq(chamados.chaveIdempotencia, chave)));
  return chamado;
}

// Devolve o id, ou undefined se a pessoa já usou a chave. O índice único decide entre envios simultâneos: os demais
// esperam o primeiro e não gravam nada.
export async function inserir(db: Conexao, usuario: Usuario, dados: NovoChamado, chave?: string) {
  const [criado] = await db
    .insert(chamados)
    .values({ ...dados, usuarioId: usuario.id, chaveIdempotencia: chave })
    .onConflictDoNothing({ target: [chamados.usuarioId, chamados.chaveIdempotencia] })
    .returning({ id: chamados.id });
  return criado?.id;
}

// Só muda se o status atual estiver em `origens`, conferido no próprio UPDATE para mudanças simultâneas não se
// sobreporem. Diz se mudou.
export async function mudarStatusSe(db: Conexao, usuario: Usuario, id: number, status: Status, origens: Status[]) {
  const alterados = await db
    .update(chamados)
    .set({ status })
    .where(and(eq(chamados.id, id), visiveisPara(usuario), inArray(chamados.status, origens)))
    .returning({ id: chamados.id });
  return alterados.length > 0;
}

// Espera uma mudança de status em andamento e segura as próximas até o fim da transação.
export async function travar(tx: Conexao, usuario: Usuario, id: number) {
  const [chamado] = await tx
    .select({ status: chamados.status })
    .from(chamados)
    .where(and(eq(chamados.id, id), visiveisPara(usuario)))
    .for("share");
  return chamado;
}
