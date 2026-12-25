import { and, eq, gt, lte, sql } from "drizzle-orm";
import type { Db } from "../../db";
import { sessoes, usuarios } from "../../db/schema";
import { camposPublicos } from "../usuarios/service";

export const DURACAO_SESSAO_SEGUNDOS = 7 * 24 * 60 * 60;

export class CredenciaisInvalidasError extends Error {
  constructor() {
    super("E-mail ou senha inválidos");
  }
}

export class NaoAutenticadoError extends Error {
  constructor() {
    super("Faça login para continuar");
  }
}

export class SemPermissaoError extends Error {
  constructor() {
    super("Você não tem permissão para esta ação");
  }
}

// Verificado quando o e-mail não existe, para o tempo de resposta não revelar quais têm conta.
const hashFicticio = Bun.password.hash(crypto.randomUUID());

const hashDoToken = (token: string) => new Bun.CryptoHasher("sha256").update(token).digest("hex");

export async function entrar(db: Db, email: string, senha: string) {
  const [encontrado] = await db
    .select({ usuario: camposPublicos, senhaHash: usuarios.senhaHash })
    .from(usuarios)
    .where(eq(sql`lower(${usuarios.email})`, sql`lower(${email})`));

  const senhaCorreta = await Bun.password.verify(senha, encontrado?.senhaHash ?? (await hashFicticio));
  if (!encontrado || !senhaCorreta) throw new CredenciaisInvalidasError();

  const { usuario } = encontrado;
  return { token: await iniciarSessao(db, usuario.id), usuario };
}

export async function iniciarSessao(db: Db, usuarioId: number) {
  await db.delete(sessoes).where(and(eq(sessoes.usuarioId, usuarioId), lte(sessoes.expiraEm, new Date())));

  const token = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64url");
  await db.insert(sessoes).values({
    tokenHash: hashDoToken(token),
    usuarioId,
    expiraEm: new Date(Date.now() + DURACAO_SESSAO_SEGUNDOS * 1000),
  });
  return token;
}

export async function usuarioDaSessao(db: Db, token: string) {
  const [usuario] = await db
    .select(camposPublicos)
    .from(sessoes)
    .innerJoin(usuarios, eq(usuarios.id, sessoes.usuarioId))
    .where(and(eq(sessoes.tokenHash, hashDoToken(token)), gt(sessoes.expiraEm, new Date())));
  if (!usuario) throw new NaoAutenticadoError();
  return usuario;
}

export async function sair(db: Db, token: string) {
  await db.delete(sessoes).where(eq(sessoes.tokenHash, hashDoToken(token)));
}
