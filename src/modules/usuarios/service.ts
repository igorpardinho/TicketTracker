import { asc } from "drizzle-orm";
import type { Conexao, Db } from "../../db";
import { duplicado } from "../../db/erros";
import { usuarios } from "../../db/schema";
import { EmailEmUsoError } from "./erros";

export type NovoUsuario = Omit<typeof usuarios.$inferInsert, "senhaHash"> & { senha: string };

export const camposPublicos = {
  id: usuarios.id,
  nome: usuarios.nome,
  email: usuarios.email,
  perfil: usuarios.perfil,
  ativo: usuarios.ativo,
};

// Sem conferir quem pede: é o que o terminal usa para criar o primeiro admin. A API usa `cadastrarUsuario`.
export const criarUsuario = async (db: Db, { senha, ...dados }: NovoUsuario) =>
  inserirUsuario(db, { ...dados, senhaHash: await Bun.password.hash(senha) });

export async function inserirUsuario(
  db: Conexao,
  { nome, email, perfil, senhaHash }: Omit<NovoUsuario, "senha"> & { senhaHash: string },
) {
  try {
    const [usuario] = await db
      .insert(usuarios)
      .values({ nome: nome.trim(), email, perfil, senhaHash })
      .returning(camposPublicos);
    return usuario!;
  } catch (error) {
    if (duplicado(error)) throw new EmailEmUsoError();
    throw error;
  }
}

export const listarUsuarios = (db: Db) => db.select(camposPublicos).from(usuarios).orderBy(asc(usuarios.id));
