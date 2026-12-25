import { afterAll, beforeAll, beforeEach, expect, test } from "bun:test";
import { sessoes } from "../../src/db/schema";
import { criarCliente, SENHA } from "../helpers/api";
import { abrirBancoDeTeste } from "../helpers/banco";

let banco: Awaited<ReturnType<typeof abrirBancoDeTeste>>;
let api: ReturnType<typeof criarCliente>;

beforeAll(async () => {
  banco = await abrirBancoDeTeste("auth");
  api = criarCliente(banco.db);
});
afterAll(() => banco?.fechar());
beforeEach(() => banco.limpar());

test("login devolve o usuário sem a senha e um cookie protegido", async () => {
  await api.entrarComo("solicitante");
  const res = await api.pedir("POST", "/auth/login", { email: "Solicitante@Empresa.com", senha: SENHA });
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({
    id: expect.any(Number),
    nome: "solicitante",
    email: "solicitante@empresa.com",
    perfil: "solicitante",
  });
  const cookie = res.headers.get("set-cookie")!;
  expect(cookie).toContain("HttpOnly");
  expect(cookie).toContain("Secure");
  expect(cookie).toContain("SameSite=Lax");
});

test("o cookie recebido no login dá acesso à API", async () => {
  await api.entrarComo("admin");
  const login = await api.pedir("POST", "/auth/login", { email: "admin@empresa.com", senha: SENHA });
  const cookie = login.headers.get("set-cookie")!.split(";")[0]!;
  expect((await api.pedir("GET", "/auth/eu", undefined, cookie)).status).toBe(200);
});

test("sem cookie seguro, o login funciona em HTTP local", async () => {
  await api.entrarComo("admin");
  const res = await criarCliente(banco.db, false).pedir("POST", "/auth/login", {
    email: "admin@empresa.com",
    senha: SENHA,
  });
  expect(res.headers.get("set-cookie")).not.toContain("Secure");
});

test("senha errada e e-mail inexistente recebem a mesma resposta 401", async () => {
  await api.entrarComo("admin");
  const senhaErrada = await api.pedir("POST", "/auth/login", { email: "admin@empresa.com", senha: "errada" });
  const semConta = await api.pedir("POST", "/auth/login", { email: "ninguem@empresa.com", senha: "errada" });
  expect(senhaErrada.status).toBe(401);
  expect(semConta.status).toBe(401);
  expect(await senhaErrada.json()).toEqual(await semConta.json());
  expect(senhaErrada.headers.get("set-cookie")).toBeNull();
});

test("GET /auth/eu devolve o usuário da sessão", async () => {
  const cookie = await api.entrarComo("atendente");
  const res = await api.pedir("GET", "/auth/eu", undefined, cookie);
  expect(res.status).toBe(200);
  expect(await res.json()).toMatchObject({ email: "atendente@empresa.com", perfil: "atendente" });
});

test.each([undefined, "sessao=invalida"])("GET /auth/eu com cookie %p responde 401", async (cookie) => {
  expect((await api.pedir("GET", "/auth/eu", undefined, cookie)).status).toBe(401);
});

test("sessão expirada responde 401", async () => {
  const cookie = await api.entrarComo("admin");
  await banco.db.update(sessoes).set({ expiraEm: new Date(Date.now() - 1000) });
  expect((await api.pedir("GET", "/auth/eu", undefined, cookie)).status).toBe(401);
});

test("logout invalida a sessão no servidor", async () => {
  const cookie = await api.entrarComo("admin");
  expect((await api.pedir("POST", "/auth/logout", undefined, cookie)).status).toBe(204);
  expect((await api.pedir("GET", "/auth/eu", undefined, cookie)).status).toBe(401);
});

test("o token da sessão não fica legível no banco", async () => {
  const cookie = await api.entrarComo("admin");
  const [sessao] = await banco.db.select().from(sessoes);
  expect(cookie).not.toContain(sessao!.tokenHash);
});
