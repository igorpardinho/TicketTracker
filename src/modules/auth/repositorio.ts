import { and, eq, gt, lte, ne, or, sql } from "drizzle-orm";
import type { Conexao } from "../../db";
import { usuarioPublico } from "../../db/campos";
import { sessoes, tentativasLogin, usuarios } from "../../db/schema";

// Contas

const conta = (db: Conexao) => db.select({ usuario: usuarioPublico, senhaHash: usuarios.senhaHash }).from(usuarios);

export async function buscarContaPorEmail(db: Conexao, email: string) {
  const [encontrada] = await conta(db).where(eq(sql`lower(${usuarios.email})`, sql`lower(${email})`));
  return encontrada;
}

// Espera quem estiver alterando a conta e impede que a alterem até o fim da transação.
export async function travarConta(tx: Conexao, id: number) {
  const [encontrada] = await conta(tx).where(eq(usuarios.id, id)).for("share");
  return encontrada;
}

// Só troca se o hash ainda for `de`. Diz se trocou.
export async function trocarHash(tx: Conexao, id: number, { de, para }: { de: string; para: string }) {
  const alterados = await tx
    .update(usuarios)
    .set({ senhaHash: para })
    .where(and(eq(usuarios.id, id), eq(usuarios.senhaHash, de)))
    .returning({ id: usuarios.id });
  return alterados.length > 0;
}

// Sessões

export const inserirSessao = (db: Conexao, sessao: typeof sessoes.$inferInsert) => db.insert(sessoes).values(sessao);

export async function buscarUsuarioDaSessao(db: Conexao, tokenHash: string) {
  const [usuario] = await db
    .select(usuarioPublico)
    .from(sessoes)
    .innerJoin(usuarios, eq(usuarios.id, sessoes.usuarioId))
    .where(and(eq(sessoes.tokenHash, tokenHash), gt(sessoes.expiraEm, new Date()), usuarios.ativo));
  return usuario;
}

export const apagarSessao = (db: Conexao, tokenHash: string) => db.delete(sessoes).where(eq(sessoes.tokenHash, tokenHash));

export const apagarSessoesVencidas = (db: Conexao, usuarioId: number) =>
  db.delete(sessoes).where(and(eq(sessoes.usuarioId, usuarioId), lte(sessoes.expiraEm, new Date())));

export const apagarSessoes = (db: Conexao, usuarioId: number, { menos }: { menos?: string } = {}) =>
  db.delete(sessoes).where(and(eq(sessoes.usuarioId, usuarioId), menos ? ne(sessoes.tokenHash, menos) : undefined));

// Tentativas de login. O e-mail é guardado em minúsculas.

const doEmail = (email: string) => eq(tentativasLogin.email, sql`lower(${email})`);

export const apagarTentativasVencidas = (db: Conexao) =>
  db.delete(tentativasLogin).where(lte(tentativasLogin.expiraEm, new Date()));

// Soma e lê em um comando só, para tentativas simultâneas não se perderem. O prazo é o da primeira.
export async function somarTentativa(db: Conexao, { email, origem, expiraEm }: { email: string; origem: string; expiraEm: Date }) {
  const [registro] = await db
    .insert(tentativasLogin)
    .values({ email: sql`lower(${email})`, origem, tentativas: 1, expiraEm })
    .onConflictDoUpdate({
      target: [tentativasLogin.email, tentativasLogin.origem],
      set: { tentativas: sql`${tentativasLogin.tentativas} + 1` },
    })
    .returning();
  return registro!;
}

// Sem `origem`, apaga as da conta em todos os endereços.
export const apagarTentativas = (db: Conexao, email: string, origem?: string) =>
  db.delete(tentativasLogin).where(and(doEmail(email), origem === undefined ? undefined : eq(tentativasLogin.origem, origem)));

// Tira uma tentativa da soma do endereço e uma da soma da conta.
export const descontarDasSomas = (db: Conexao, email: string, origem: string) =>
  db
    .update(tentativasLogin)
    .set({ tentativas: sql`greatest(${tentativasLogin.tentativas} - 1, 0)` })
    .where(or(
      and(eq(tentativasLogin.email, ""), eq(tentativasLogin.origem, origem)),
      and(doEmail(email), eq(tentativasLogin.origem, "")),
    ));
