import { asc, eq, inArray } from "drizzle-orm";
import type { Conexao } from "../../db";
import { usuarioPublico } from "../../db/campos";
import { usuarios } from "../../db/schema";

export async function inserir(db: Conexao, dados: typeof usuarios.$inferInsert) {
  const [usuario] = await db.insert(usuarios).values(dados).returning(usuarioPublico);
  return usuario!;
}

export const listar = (db: Conexao) => db.select(usuarioPublico).from(usuarios).orderBy(asc(usuarios.id));

// Trava sempre na mesma ordem, para dois pedidos sobre as mesmas contas não se bloquearem.
export const travar = (tx: Conexao, ids: number[]) =>
  tx
    .select({ id: usuarios.id, ativo: usuarios.ativo })
    .from(usuarios)
    .where(inArray(usuarios.id, ids))
    .orderBy(usuarios.id)
    .for("update");

// Devolve undefined se a conta não existe.
export async function alterar(tx: Conexao, id: number, dados: { senhaHash: string } | { ativo: boolean }) {
  const [usuario] = await tx.update(usuarios).set(dados).where(eq(usuarios.id, id)).returning(usuarioPublico);
  return usuario;
}
