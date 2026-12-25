import { asc } from "drizzle-orm";
import type { Db } from "../../db";
import { usuarios } from "../../db/schema";

export type NovoUsuario = Omit<typeof usuarios.$inferInsert, "senhaHash"> & { senha: string };

export class EmailEmUsoError extends Error {
  constructor() {
    super("Já existe um usuário com este e-mail");
  }
}

export class UsuarioNaoEncontradoError extends Error {
  constructor() {
    super("Usuário não encontrado");
  }
}

export const camposPublicos = {
  id: usuarios.id,
  nome: usuarios.nome,
  email: usuarios.email,
  perfil: usuarios.perfil,
  ativo: usuarios.ativo,
};

export async function criarUsuario(db: Db, { nome, email, perfil, senha }: NovoUsuario) {
  const senhaHash = await Bun.password.hash(senha);
  try {
    const [usuario] = await db
      .insert(usuarios)
      .values({ nome: nome.trim(), email, perfil, senhaHash })
      .returning(camposPublicos);
    return usuario!;
  } catch (error) {
    if (emailDuplicado(error)) throw new EmailEmUsoError();
    throw error;
  }
}

export const listarUsuarios = (db: Db) => db.select(camposPublicos).from(usuarios).orderBy(asc(usuarios.id));

function emailDuplicado(error: unknown) {
  const causa = error instanceof Error ? error.cause : undefined;
  return causa instanceof Error && "code" in causa && causa.code === "23505";
}
