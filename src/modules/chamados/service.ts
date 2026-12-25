import { and, desc, eq, inArray } from "drizzle-orm";
import type { Db } from "../../db";
import { chamados, usuarios } from "../../db/schema";
import { ChaveReutilizadaError } from "../idempotencia";

type Usuario = Pick<typeof usuarios.$inferSelect, "id" | "perfil">;
type NovoChamado = Pick<typeof chamados.$inferInsert, "titulo" | "descricao">;
type Status = typeof chamados.$inferSelect.status;

// Para cada status de destino, de quais status se pode chegar nele.
const ORIGENS: Record<Status, Status[]> = {
  aberto: ["resolvido"],
  em_andamento: ["aberto"],
  resolvido: ["em_andamento"],
  fechado: ["resolvido"],
};

export class ChamadoNaoEncontradoError extends Error {
  constructor() {
    super("Chamado não encontrado");
  }
}

export class TransicaoInvalidaError extends Error {
  constructor(de: Status, para: Status) {
    super(`Um chamado "${de}" não pode passar para "${para}"`);
  }
}

// Solicitante só alcança os próprios chamados; os outros perfis alcançam todos.
const visiveisPara = (usuario: Usuario) =>
  usuario.perfil === "solicitante" ? eq(chamados.usuarioId, usuario.id) : undefined;

const consulta = (db: Db) =>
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

export const listarChamados = (db: Db, usuario: Usuario) =>
  consulta(db).where(visiveisPara(usuario)).orderBy(desc(chamados.id));

export async function buscarChamado(db: Db, usuario: Usuario, id: number) {
  const [chamado] = await consulta(db).where(and(eq(chamados.id, id), visiveisPara(usuario)));
  if (!chamado) throw new ChamadoNaoEncontradoError();
  return chamado;
}

// Com a mesma `chave`, devolve o chamado já aberto em vez de abrir outro.
export async function abrirChamado(db: Db, usuario: Usuario, dados: NovoChamado, chave?: string) {
  const [titulo, descricao] = [dados.titulo.trim(), dados.descricao.trim()];
  // O índice único decide entre envios simultâneos: os demais esperam o primeiro e não gravam nada.
  const [criado] = await db
    .insert(chamados)
    .values({ titulo, descricao, usuarioId: usuario.id, chaveIdempotencia: chave })
    .onConflictDoNothing({ target: [chamados.usuarioId, chamados.chaveIdempotencia] })
    .returning({ id: chamados.id });
  if (criado || !chave) return buscarChamado(db, usuario, criado!.id);

  const [original] = await consulta(db).where(and(eq(chamados.usuarioId, usuario.id), eq(chamados.chaveIdempotencia, chave)));
  if (original?.titulo !== titulo || original.descricao !== descricao) throw new ChaveReutilizadaError();
  return original;
}

export async function mudarStatus(db: Db, usuario: Usuario, id: number, status: Status) {
  // A origem é conferida no próprio UPDATE, para mudanças simultâneas não se sobreporem.
  const alterados = await db
    .update(chamados)
    .set({ status })
    .where(and(eq(chamados.id, id), visiveisPara(usuario), inArray(chamados.status, ORIGENS[status])))
    .returning({ id: chamados.id });

  const chamado = await buscarChamado(db, usuario, id);
  if (alterados.length === 0) throw new TransicaoInvalidaError(chamado.status, status);
  return chamado;
}
