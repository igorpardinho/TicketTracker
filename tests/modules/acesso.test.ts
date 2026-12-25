import { afterAll, beforeAll, beforeEach, expect, test } from "bun:test";
import { eq } from "drizzle-orm";
import type { Conexao } from "../../src/db";
import { sessoes, usuarios } from "../../src/db/schema";
import { criarCliente, SENHA } from "../helpers/api";
import { abrirBancoDeTeste } from "../helpers/banco";

let banco: Awaited<ReturnType<typeof abrirBancoDeTeste>>;
let api: ReturnType<typeof criarCliente>;

beforeAll(async () => {
  banco = await abrirBancoDeTeste("acesso");
  api = criarCliente(banco.db);
});
afterAll(() => banco?.fechar());
beforeEach(() => banco.limpar());

const eu = (cookie: string) => api.pedir("GET", "/auth/eu", undefined, cookie);
const idDe = async (cookie: string) => ((await (await eu(cookie)).json()) as { id: number }).id;
const entrar = (nome: string, senha: string) =>
  api.pedir("POST", "/auth/login", { email: `${nome}@empresa.com`, senha });
const redefinir = (id: number, novaSenha: string, cookie?: string) =>
  api.pedir("PUT", `/usuarios/${id}/senha`, { novaSenha }, cookie);
const definirAtivo = (id: number, ativo: unknown, cookie?: string) =>
  api.pedir("PATCH", `/usuarios/${id}/ativo`, { ativo }, cookie);

test("admin redefine a senha: só a nova entra e as sessões da pessoa acabam", async () => {
  const admin = await api.entrarComo("admin");
  const ana = await api.entrarComo("solicitante", "ana");
  expect((await redefinir(await idDe(ana), "nova-senha-1", admin)).status).toBe(204);

  expect((await eu(ana)).status).toBe(401);
  expect((await eu(admin)).status).toBe(200);
  expect((await entrar("ana", SENHA)).status).toBe(401);
  expect((await entrar("ana", "nova-senha-1")).status).toBe(200);
});

test("redefinir a senha libera a conta bloqueada por tentativas", async () => {
  const admin = await api.entrarComo("admin");
  const id = await idDe(await api.entrarComo("solicitante", "ana"));
  for (let i = 0; i < 5; i++) await entrar("ana", "errada");
  expect((await entrar("ana", SENHA)).status).toBe(429);

  await redefinir(id, "nova-senha-1", admin);
  expect((await entrar("ana", "nova-senha-1")).status).toBe(200);
});

test("admin não redefine a própria senha sem informar a atual", async () => {
  const admin = await api.entrarComo("admin");
  expect((await redefinir(await idDe(admin), "nova-senha-1", admin)).status).toBe(409);
  expect((await entrar("admin", SENHA)).status).toBe(200);
});

test("desativar encerra o acesso e reativar devolve", async () => {
  const admin = await api.entrarComo("admin");
  const ana = await api.entrarComo("solicitante", "ana");
  const id = await idDe(ana);

  const res = await definirAtivo(id, false, admin);
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ id, nome: "ana", email: "ana@empresa.com", perfil: "solicitante", ativo: false });
  expect((await eu(ana)).status).toBe(401);
  expect((await entrar("ana", SENHA)).status).toBe(403);
  // Sem a senha certa, a resposta não revela que a conta existe.
  expect((await entrar("ana", "errada")).status).toBe(401);

  expect((await definirAtivo(id, true, admin)).status).toBe(200);
  // A sessão antiga não volta a valer.
  expect((await eu(ana)).status).toBe(401);
  expect((await entrar("ana", SENHA)).status).toBe(200);
});

test("sessão de conta inativa não vale, mesmo que ainda exista", async () => {
  const ana = await api.entrarComo("solicitante", "ana");
  await banco.db.update(usuarios).set({ ativo: false });
  expect((await eu(ana)).status).toBe(401);
});

test("desativar mantém os chamados da pessoa", async () => {
  const admin = await api.entrarComo("admin");
  const ana = await api.entrarComo("solicitante", "ana");
  await api.pedir("POST", "/chamados", { titulo: "Impressora", descricao: "Não liga" }, ana);
  await definirAtivo(await idDe(ana), false, admin);
  expect(await (await api.pedir("GET", "/chamados", undefined, admin)).json()).toMatchObject([
    { titulo: "Impressora", usuario: { nome: "ana" } },
  ]);
});

test("admin não desativa a própria conta", async () => {
  const admin = await api.entrarComo("admin");
  expect((await definirAtivo(await idDe(admin), false, admin)).status).toBe(409);
  expect((await eu(admin)).status).toBe(200);
});

test("dois admins se desativando ao mesmo tempo: sempre sobra um ativo", async () => {
  for (let rodada = 0; rodada < 10; rodada++) {
    await banco.limpar();
    const a = await api.entrarComo("admin", "a");
    const b = await api.entrarComo("admin", "b");
    const [idA, idB] = [await idDe(a), await idDe(b)];
    const respostas = await Promise.all([definirAtivo(idB, false, a), definirAtivo(idA, false, b)]);
    expect(respostas.map((r) => r.status).sort()).toEqual([200, 401]);
    const ativos = (await banco.db.select().from(usuarios)).filter((u) => u.ativo);
    expect(ativos).toHaveLength(1);
  }
});

// Custo mínimo, como em `helpers/api.ts`.
const senhaDoAdmin = "senha-do-admin-1";
const hashDoAdmin = Bun.password.hash(senhaDoAdmin, { algorithm: "argon2id", memoryCost: 8, timeCost: 1 });

// Faz o papel do admin: grava, deixa o pedido da pessoa chegar no meio e só então confirma.
async function durante(gravar: (tx: Conexao) => Promise<unknown>, pedir: () => Response | Promise<Response>) {
  let resposta!: Promise<Response>;
  await banco.db.transaction(async (tx) => {
    await gravar(tx);
    resposta = Promise.resolve(pedir());
    await Bun.sleep(400);
  });
  return resposta;
}

test("login durante a redefinição da senha não abre sessão com a senha antiga", async () => {
  await api.entrarComo("solicitante", "ana");
  const senhaHash = await hashDoAdmin;
  const res = await durante(async (tx) => {
    await tx.update(usuarios).set({ senhaHash });
    await tx.delete(sessoes);
  }, () => entrar("ana", SENHA));
  expect(res.status).toBe(401);
  expect(await banco.db.select().from(sessoes)).toHaveLength(0);
});

test("login durante a desativação não deixa sessão para depois", async () => {
  await api.entrarComo("solicitante", "ana");
  const res = await durante(async (tx) => {
    await tx.update(usuarios).set({ ativo: false });
    await tx.delete(sessoes);
  }, () => entrar("ana", SENHA));
  expect(res.status).toBe(403);
  expect(await banco.db.select().from(sessoes)).toHaveLength(0);
});

test("troca de senha durante a redefinição não sobrescreve a do admin", async () => {
  const ana = await api.entrarComo("solicitante", "ana");
  const senhaHash = await hashDoAdmin;
  const res = await durante(
    async (tx) => tx.update(usuarios).set({ senhaHash }),
    () => api.pedir("POST", "/auth/senha", { senhaAtual: SENHA, novaSenha: "nova-senha-1" }, ana),
  );
  expect(res.status).toBe(403);
  expect((await entrar("ana", senhaDoAdmin)).status).toBe(200);
  expect((await entrar("ana", "nova-senha-1")).status).toBe(401);
});

// Outro admin desativa `id` enquanto o pedido dessa pessoa está em andamento.
const duranteADesativacaoDe = (id: number, pedir: () => Response | Promise<Response>) =>
  durante(async (tx) => {
    await tx.update(usuarios).set({ ativo: false }).where(eq(usuarios.id, id));
    await tx.delete(sessoes).where(eq(sessoes.usuarioId, id));
  }, pedir);

test("admin desativado durante o pedido não redefine a senha de ninguém", async () => {
  const admin = await api.entrarComo("admin");
  const idDaAna = await idDe(await api.entrarComo("solicitante", "ana"));
  const res = await duranteADesativacaoDe(await idDe(admin), () => redefinir(idDaAna, "nova-senha-1", admin));
  expect(res.status).toBe(401);
  expect((await entrar("ana", SENHA)).status).toBe(200);
});

test("admin desativado durante o pedido não cadastra ninguém", async () => {
  const admin = await api.entrarComo("admin");
  const novo = { nome: "Bia", email: "bia@empresa.com", perfil: "admin", senha: "senha-da-bia-1" };
  const res = await duranteADesativacaoDe(await idDe(admin), () => api.pedir("POST", "/usuarios", novo, admin));
  expect(res.status).toBe(401);
  expect(await banco.db.select().from(usuarios)).toHaveLength(1);
});

test("só admin redefine senhas e desativa contas", async () => {
  const id = await idDe(await api.entrarComo("solicitante", "ana"));
  for (const perfil of ["solicitante", "atendente"] as const) {
    const cookie = await api.entrarComo(perfil);
    expect((await redefinir(id, "nova-senha-1", cookie)).status).toBe(403);
    expect((await definirAtivo(id, false, cookie)).status).toBe(403);
  }
  expect((await redefinir(id, "nova-senha-1")).status).toBe(401);
  expect((await definirAtivo(id, false)).status).toBe(401);
});

test("usuário inexistente responde 404", async () => {
  const admin = await api.entrarComo("admin");
  expect((await redefinir(999_999, "nova-senha-1", admin)).status).toBe(404);
  expect((await definirAtivo(999_999, false, admin)).status).toBe(404);
});

test("dados inválidos respondem 422", async () => {
  const admin = await api.entrarComo("admin");
  const id = await idDe(await api.entrarComo("solicitante"));
  expect((await redefinir(id, "1234567", admin)).status).toBe(422);
  expect((await definirAtivo(id, "talvez", admin)).status).toBe(422);
  expect((await definirAtivo(0, false, admin)).status).toBe(422);
});
