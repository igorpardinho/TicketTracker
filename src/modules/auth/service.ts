import { and, eq, gt, inArray, lte, ne, or, sql } from "drizzle-orm";
import type { Conexao, Db } from "../../db";
import { sessoes, tentativasLogin, usuarios } from "../../db/schema";
import { camposPublicos, inserirUsuario, type NovoUsuario, UsuarioNaoEncontradoError } from "../usuarios/service";

export const DURACAO_SESSAO_SEGUNDOS = 7 * 24 * 60 * 60;
// Erros aceitos por prazo. O principal é por conta e endereço: errar a senha de alguém não o impede de entrar de outro lugar.
const MAXIMO_POR_CONTA_E_ORIGEM = 5;
// Quem testa muitas contas de um endereço só. Tem folga para uma empresa inteira atrás do mesmo endereço.
const MAXIMO_POR_ORIGEM = 30;
// Quem testa uma conta a partir de muitos endereços.
const MAXIMO_POR_CONTA = 100;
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

type Credenciais = { email: string; senha: string; origem: string };

// Confere a senha e devolve o usuário e o hash conferido, ou undefined se o e-mail ou a senha estiverem errados.
// O cálculo é lento e fica fora de transação: quem gravar algo depois exige que `senhaHash` ainda seja o atual.
async function conferirSenha(db: Db, { email, senha, origem }: Credenciais) {
  await registrarTentativa(db, email, origem);

  const [encontrado] = await db
    .select({ usuario: camposPublicos, senhaHash: usuarios.senhaHash })
    .from(usuarios)
    .where(eq(sql`lower(${usuarios.email})`, sql`lower(${email})`));
  const senhaCorreta = await Bun.password.verify(senha, encontrado?.senhaHash ?? (await hashFicticio));
  if (!encontrado || !senhaCorreta) return undefined;

  await esquecerTentativa(db, email, origem);
  return encontrado;
}

// Conta a tentativa antes de conferir a senha, para requisições simultâneas não passarem do limite.
async function registrarTentativa(db: Db, email: string, origem: string) {
  const agora = Date.now();
  await db.delete(tentativasLogin).where(lte(tentativasLogin.expiraEm, new Date(agora)));

  const contar = async (chave: { email: string; origem: string }, maximo: number) => {
    const [registro] = await db
      .insert(tentativasLogin)
      .values({
        email: sql`lower(${chave.email})`,
        origem: chave.origem,
        tentativas: 1,
        expiraEm: new Date(agora + BLOQUEIO_SEGUNDOS * 1000),
      })
      .onConflictDoUpdate({
        target: [tentativasLogin.email, tentativasLogin.origem],
        set: { tentativas: sql`${tentativasLogin.tentativas} + 1` },
      })
      .returning();
    if (registro!.tentativas > maximo) {
      throw new TentativasExcedidasError(Math.max(1, Math.ceil((registro!.expiraEm.getTime() - agora) / 1000)));
    }
  };
  // A soma da conta vem por último: quem já foi barrado antes não pode aumentá-la e trancar a pessoa para todos.
  await contar({ email: "", origem }, MAXIMO_POR_ORIGEM);
  await contar({ email, origem }, MAXIMO_POR_CONTA_E_ORIGEM);
  await contar({ email, origem: "" }, MAXIMO_POR_CONTA);
}

// Senha certa: zera os erros da pessoa neste endereço e devolve só esta tentativa às somas.
async function esquecerTentativa(db: Db, email: string, origem: string) {
  const daConta = eq(tentativasLogin.email, sql`lower(${email})`);
  await db.delete(tentativasLogin).where(and(daConta, eq(tentativasLogin.origem, origem)));
  await db
    .update(tentativasLogin)
    .set({ tentativas: sql`greatest(${tentativasLogin.tentativas} - 1, 0)` })
    .where(or(
      and(eq(tentativasLogin.email, ""), eq(tentativasLogin.origem, origem)),
      and(daConta, eq(tentativasLogin.origem, "")),
    ));
}

export async function entrar(db: Db, credenciais: Credenciais) {
  const conferido = await conferirSenha(db, credenciais);
  if (!conferido) throw new CredenciaisInvalidasError();

  return db.transaction(async (tx) => {
    // A trava faz a sessão esperar uma redefinição de senha ou desativação em andamento, que encerra as que já existem.
    // Ela precisa durar até a sessão ser gravada: antes disso, a do admin não a encontraria para encerrar.
    const [atual] = await tx
      .select({ usuario: camposPublicos, senhaHash: usuarios.senhaHash })
      .from(usuarios)
      .where(eq(usuarios.id, conferido.usuario.id))
      .for("share");
    if (atual?.senhaHash !== conferido.senhaHash) throw new CredenciaisInvalidasError();
    if (!atual.usuario.ativo) throw new ContaDesativadaError();
    return { token: await iniciarSessao(tx, atual.usuario.id), usuario: atual.usuario };
  });
}

// Mantém a sessão do token informado e encerra as demais.
export async function trocarSenha(
  db: Db,
  { email, origem, token, senhaAtual, novaSenha }: Omit<Credenciais, "senha"> & {
    token: string;
    senhaAtual: string;
    novaSenha: string;
  },
) {
  const conferido = await conferirSenha(db, { email, origem, senha: senhaAtual });
  if (!conferido) throw new SenhaAtualIncorretaError();
  const { id } = conferido.usuario;

  const senhaHash = await Bun.password.hash(novaSenha);
  await db.transaction(async (tx) => {
    const alterados = await tx
      .update(usuarios)
      .set({ senhaHash })
      .where(and(eq(usuarios.id, id), eq(usuarios.senhaHash, conferido.senhaHash)))
      .returning({ id: usuarios.id });
    if (alterados.length === 0) throw new SenhaAtualIncorretaError();
    await tx
      .delete(sessoes)
      .where(and(eq(sessoes.usuarioId, id), ne(sessoes.tokenHash, hashDoToken(token))));
  });
}

// Confere de novo, na hora de gravar, se quem pede ainda é um admin ativo: outro pode tê-lo desativado durante o pedido.
// Trava as duas contas, sempre na mesma ordem, para dois admins agindo um sobre o outro não se bloquearem.
async function exigirAdminAtivo(tx: Conexao, adminId: number, alvoId = adminId) {
  const contas = await tx
    .select({ id: usuarios.id, ativo: usuarios.ativo })
    .from(usuarios)
    .where(inArray(usuarios.id, [adminId, alvoId]))
    .orderBy(usuarios.id)
    .for("update");
  if (!contas.some((conta) => conta.id === adminId && conta.ativo)) throw new NaoAutenticadoError();
}

export async function cadastrarUsuario(db: Db, adminId: number, { senha, ...dados }: NovoUsuario) {
  const senhaHash = await Bun.password.hash(senha);
  return db.transaction(async (tx) => {
    await exigirAdminAtivo(tx, adminId);
    return inserirUsuario(tx, { ...dados, senhaHash });
  });
}

// Redefinição pelo admin: encerra todas as sessões da pessoa e libera a conta se estiver bloqueada.
export async function redefinirSenha(db: Db, adminId: number, id: number, novaSenha: string) {
  if (id === adminId) throw new ContaPropriaError("Para trocar a própria senha, informe a senha atual em /auth/senha");

  const senhaHash = await Bun.password.hash(novaSenha);
  await db.transaction(async (tx) => {
    await exigirAdminAtivo(tx, adminId, id);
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
    // Sem isto, dois admins se desativando ao mesmo tempo deixariam o sistema sem nenhum.
    await exigirAdminAtivo(tx, adminId, id);
    const [usuario] = await tx.update(usuarios).set({ ativo }).where(eq(usuarios.id, id)).returning(camposPublicos);
    if (!usuario) throw new UsuarioNaoEncontradoError();
    if (!ativo) await tx.delete(sessoes).where(eq(sessoes.usuarioId, id));
    return usuario;
  });
}

export async function iniciarSessao(db: Conexao, usuarioId: number) {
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
