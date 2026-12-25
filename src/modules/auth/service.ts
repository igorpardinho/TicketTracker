import { and, eq, gt, inArray, lte, ne, sql } from "drizzle-orm";
import type { Db } from "../../db";
import { sessoes, tentativasLogin, usuarios } from "../../db/schema";
import { camposPublicos, UsuarioNaoEncontradoError } from "../usuarios/service";

export const DURACAO_SESSAO_SEGUNDOS = 7 * 24 * 60 * 60;
const MAXIMO_DE_TENTATIVAS = 5;
const BLOQUEIO_SEGUNDOS = 15 * 60;

export class CredenciaisInvalidasError extends Error {
  constructor() {
    super("E-mail ou senha inválidos");
  }
}

export class ContaDesativadaError extends Error {
  constructor() {
    super("Esta conta está desativada. Procure um administrador");
  }
}

export class ContaPropriaError extends Error {}

export class SenhaAtualIncorretaError extends Error {
  constructor() {
    super("Senha atual incorreta");
  }
}

export class TentativasExcedidasError extends Error {
  constructor(readonly segundosDeEspera: number) {
    super("Muitas tentativas. Aguarde alguns minutos e tente de novo");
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

// Confere a senha e devolve o usuário, ou undefined se o e-mail ou a senha estiverem errados.
async function conferirSenha(db: Db, email: string, senha: string) {
  await registrarTentativa(db, email);

  const [encontrado] = await db
    .select({ usuario: camposPublicos, senhaHash: usuarios.senhaHash })
    .from(usuarios)
    .where(eq(sql`lower(${usuarios.email})`, sql`lower(${email})`));
  const senhaCorreta = await Bun.password.verify(senha, encontrado?.senhaHash ?? (await hashFicticio));
  if (!encontrado || !senhaCorreta) return undefined;

  await db.delete(tentativasLogin).where(eq(tentativasLogin.email, sql`lower(${email})`));
  return encontrado.usuario;
}

// Conta a tentativa antes de conferir a senha, para requisições simultâneas não passarem do limite.
async function registrarTentativa(db: Db, email: string) {
  const agora = Date.now();
  await db.delete(tentativasLogin).where(lte(tentativasLogin.expiraEm, new Date(agora)));
  const [registro] = await db
    .insert(tentativasLogin)
    .values({ email: sql`lower(${email})`, tentativas: 1, expiraEm: new Date(agora + BLOQUEIO_SEGUNDOS * 1000) })
    .onConflictDoUpdate({
      target: tentativasLogin.email,
      set: { tentativas: sql`${tentativasLogin.tentativas} + 1` },
    })
    .returning();
  if (registro!.tentativas > MAXIMO_DE_TENTATIVAS) {
    throw new TentativasExcedidasError(Math.max(1, Math.ceil((registro!.expiraEm.getTime() - agora) / 1000)));
  }
}

export async function entrar(db: Db, email: string, senha: string) {
  const usuario = await conferirSenha(db, email, senha);
  if (!usuario) throw new CredenciaisInvalidasError();
  if (!usuario.ativo) throw new ContaDesativadaError();
  return { token: await iniciarSessao(db, usuario.id), usuario };
}

// Mantém a sessão do token informado e encerra as demais.
export async function trocarSenha(
  db: Db,
  { email, token, senhaAtual, novaSenha }: { email: string; token: string; senhaAtual: string; novaSenha: string },
) {
  const usuario = await conferirSenha(db, email, senhaAtual);
  if (!usuario) throw new SenhaAtualIncorretaError();

  const senhaHash = await Bun.password.hash(novaSenha);
  await db.transaction(async (tx) => {
    await tx.update(usuarios).set({ senhaHash }).where(eq(usuarios.id, usuario.id));
    await tx
      .delete(sessoes)
      .where(and(eq(sessoes.usuarioId, usuario.id), ne(sessoes.tokenHash, hashDoToken(token))));
  });
}

// Redefinição pelo admin: encerra todas as sessões da pessoa e libera a conta se estiver bloqueada.
export async function redefinirSenha(db: Db, adminId: number, id: number, novaSenha: string) {
  if (id === adminId) throw new ContaPropriaError("Para trocar a própria senha, informe a senha atual em /auth/senha");

  const senhaHash = await Bun.password.hash(novaSenha);
  await db.transaction(async (tx) => {
    const [usuario] = await tx
      .update(usuarios)
      .set({ senhaHash })
      .where(eq(usuarios.id, id))
      .returning({ email: usuarios.email });
    if (!usuario) throw new UsuarioNaoEncontradoError();
    await tx.delete(sessoes).where(eq(sessoes.usuarioId, id));
    await tx.delete(tentativasLogin).where(eq(tentativasLogin.email, sql`lower(${usuario.email})`));
  });
}

export async function definirAtivo(db: Db, adminId: number, id: number, ativo: boolean) {
  if (id === adminId) throw new ContaPropriaError("Você não pode ativar ou desativar a própria conta");

  return db.transaction(async (tx) => {
    // Trava as duas contas, sempre na mesma ordem, e confere de novo quem pede:
    // sem isso, dois admins se desativando ao mesmo tempo deixariam o sistema sem nenhum.
    const contas = await tx
      .select({ id: usuarios.id, ativo: usuarios.ativo })
      .from(usuarios)
      .where(inArray(usuarios.id, [adminId, id]))
      .orderBy(usuarios.id)
      .for("update");
    if (!contas.some((conta) => conta.id === adminId && conta.ativo)) throw new NaoAutenticadoError();

    const [usuario] = await tx.update(usuarios).set({ ativo }).where(eq(usuarios.id, id)).returning(camposPublicos);
    if (!usuario) throw new UsuarioNaoEncontradoError();
    if (!ativo) await tx.delete(sessoes).where(eq(sessoes.usuarioId, id));
    return usuario;
  });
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
    .where(and(eq(sessoes.tokenHash, hashDoToken(token)), gt(sessoes.expiraEm, new Date()), usuarios.ativo));
  if (!usuario) throw new NaoAutenticadoError();
  return usuario;
}

export async function sair(db: Db, token: string) {
  await db.delete(sessoes).where(eq(sessoes.tokenHash, hashDoToken(token)));
}
