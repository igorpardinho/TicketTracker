import { and, asc, eq } from "drizzle-orm";
import type { Db } from "../../db";
import { chamados, comentarios, usuarios } from "../../db/schema";
import { SemPermissaoError } from "../auth/service";
import { buscarChamado } from "../chamados/service";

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

export async function comentar(
  db: Db,
  autor: Autor,
  chamadoId: number,
  { texto, interno = false }: { texto: string; interno?: boolean },
) {
  if (interno && autor.perfil === "solicitante") throw new SemPermissaoError();
  await buscarChamado(db, autor, chamadoId);

  return db.transaction(async (tx) => {
    // A trava faz o comentário esperar um fechamento em andamento, e vice-versa.
    const [chamado] = await tx
      .select({ status: chamados.status })
      .from(chamados)
      .where(eq(chamados.id, chamadoId))
      .for("share");
    if (chamado?.status === "fechado") throw new ChamadoFechadoError();

    const [comentario] = await tx
      .insert(comentarios)
      .values({ chamadoId, autorId: autor.id, texto: texto.trim(), interno })
      .returning(campos);
    return { ...comentario!, autor: { id: autor.id, nome: autor.nome } };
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
