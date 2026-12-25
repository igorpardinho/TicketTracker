import { and, asc, eq } from "drizzle-orm";
import type { Conexao, Db } from "../../db";
import { chamados, comentarios, usuarios } from "../../db/schema";
import { SemPermissaoError } from "../auth/service";
import { buscarChamado } from "../chamados/service";
import { ChaveReutilizadaError } from "../idempotencia";

type Autor = Pick<typeof usuarios.$inferSelect, "id" | "nome" | "perfil">;

export class ChamadoFechadoError extends Error {
  constructor() {
    super("Um chamado fechado não recebe comentários");
  }
}

const campos = {
  id: comentarios.id,
  texto: comentarios.texto,
  interno: comentarios.interno,
  dataCriacao: comentarios.dataCriacao,
};

type NovoComentario = { chamadoId: number; texto: string; interno: boolean };

// O comentário que a pessoa já gravou com esta chave, se houver.
async function buscarPorChave(db: Conexao, autor: Autor, chave: string, enviado: NovoComentario) {
  const [original] = await db
    .select({ ...campos, chamadoId: comentarios.chamadoId })
    .from(comentarios)
    .where(and(eq(comentarios.autorId, autor.id), eq(comentarios.chaveIdempotencia, chave)));
  if (!original) return undefined;
  const { chamadoId, ...comentario } = original;
  if (chamadoId !== enviado.chamadoId || comentario.texto !== enviado.texto || comentario.interno !== enviado.interno) {
    throw new ChaveReutilizadaError();
  }
  return comentario;
}

// Com a mesma `chave`, devolve o comentário já gravado em vez de gravar outro.
export async function comentar(
  db: Db,
  autor: Autor,
  chamadoId: number,
  { texto, interno = false }: { texto: string; interno?: boolean },
  chave?: string,
) {
  if (interno && autor.perfil === "solicitante") throw new SemPermissaoError();
  await buscarChamado(db, autor, chamadoId);
  const novo = { chamadoId, texto: texto.trim(), interno };
  const comAutor = <T>(comentario: T) => ({ ...comentario, autor: { id: autor.id, nome: autor.nome } });

  return db.transaction(async (tx) => {
    // A trava faz o comentário esperar um fechamento em andamento, e vice-versa.
    const [chamado] = await tx
      .select({ status: chamados.status })
      .from(chamados)
      .where(eq(chamados.id, chamadoId))
      .for("share");
    // Antes de recusar por estar fechado: o que foi gravado antes do fechamento continua valendo.
    const repetido = chave && (await buscarPorChave(tx, autor, chave, novo));
    if (repetido) return comAutor(repetido);
    if (chamado?.status === "fechado") throw new ChamadoFechadoError();

    const [comentario] = await tx
      .insert(comentarios)
      .values({ ...novo, autorId: autor.id, chaveIdempotencia: chave })
      .onConflictDoNothing({ target: [comentarios.autorId, comentarios.chaveIdempotencia] })
      .returning(campos);
    if (comentario) return comAutor(comentario);
    // Um envio simultâneo com a mesma chave gravou primeiro.
    const simultaneo = chave && (await buscarPorChave(tx, autor, chave, novo));
    if (!simultaneo) throw new Error("O comentário não foi gravado nem encontrado pela chave");
    return comAutor(simultaneo);
  });
}

export async function listarComentarios(db: Db, usuario: Autor, chamadoId: number) {
  await buscarChamado(db, usuario, chamadoId);
  const visiveis = usuario.perfil === "solicitante" ? eq(comentarios.interno, false) : undefined;
  return db
    .select({ ...campos, autor: { id: usuarios.id, nome: usuarios.nome } })
    .from(comentarios)
    .innerJoin(usuarios, eq(usuarios.id, comentarios.autorId))
    .where(and(eq(comentarios.chamadoId, chamadoId), visiveis))
    .orderBy(asc(comentarios.id));
}
