import { and, asc, eq } from "drizzle-orm";
import type { Conexao } from "../../db";
import { comentarios, usuarios } from "../../db/schema";

export type NovoComentario = { chamadoId: number; autorId: number; texto: string; interno: boolean };

const campos = {
  id: comentarios.id,
  texto: comentarios.texto,
  interno: comentarios.interno,
  dataCriacao: comentarios.dataCriacao,
};

export const listar = (db: Conexao, chamadoId: number, { comInternos }: { comInternos: boolean }) =>
  db
    .select({ ...campos, autor: { id: usuarios.id, nome: usuarios.nome } })
    .from(comentarios)
    .innerJoin(usuarios, eq(usuarios.id, comentarios.autorId))
    .where(and(eq(comentarios.chamadoId, chamadoId), comInternos ? undefined : eq(comentarios.interno, false)))
    .orderBy(asc(comentarios.id));

export async function buscarPorChave(db: Conexao, autorId: number, chave: string) {
  const [encontrado] = await db
    .select({ comentario: campos, chamadoId: comentarios.chamadoId })
    .from(comentarios)
    .where(and(eq(comentarios.autorId, autorId), eq(comentarios.chaveIdempotencia, chave)));
  return encontrado;
}

// Devolve undefined se a pessoa já usou a chave, inclusive em um envio simultâneo, que este espera terminar.
export async function inserir(db: Conexao, novo: NovoComentario, chave?: string) {
  const [comentario] = await db
    .insert(comentarios)
    .values({ ...novo, chaveIdempotencia: chave })
    .onConflictDoNothing({ target: [comentarios.autorId, comentarios.chaveIdempotencia] })
    .returning(campos);
  return comentario;
}
