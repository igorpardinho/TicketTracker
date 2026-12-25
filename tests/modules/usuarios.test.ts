import { afterAll, beforeAll, beforeEach, expect, test } from "bun:test";
import { criarCliente, SENHA } from "../helpers/api";
import { abrirBancoDeTeste } from "../helpers/banco";

const bia = { nome: "Bia", email: "bia@empresa.com", perfil: "atendente", senha: SENHA };

let banco: Awaited<ReturnType<typeof abrirBancoDeTeste>>;
let api: ReturnType<typeof criarCliente>;

beforeAll(async () => {
  banco = await abrirBancoDeTeste("usuarios");
  api = criarCliente(banco.db);
});
afterAll(() => banco?.fechar());
beforeEach(() => banco.limpar());

test("admin cadastra um usuário, que consegue entrar", async () => {
  const admin = await api.entrarComo("admin");
  const res = await api.pedir("POST", "/usuarios", bia, admin);
  expect(res.status).toBe(201);
  expect(await res.json()).toEqual({
    id: expect.any(Number),
    nome: "Bia",
    email: "bia@empresa.com",
    perfil: "atendente",
    ativo: true,
  });
  const login = await api.pedir("POST", "/auth/login", { email: bia.email, senha: SENHA });
  expect(login.status).toBe(200);
});

test("admin lista os usuários sem expor senhas", async () => {
  const admin = await api.entrarComo("admin");
  const res = await api.pedir("GET", "/usuarios", undefined, admin);
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual([
    { id: expect.any(Number), nome: "admin", email: "admin@empresa.com", perfil: "admin", ativo: true },
  ]);
});

test.each(["solicitante", "atendente"] as const)("%s não cadastra nem lista usuários", async (perfil) => {
  const cookie = await api.entrarComo(perfil);
  expect((await api.pedir("POST", "/usuarios", bia, cookie)).status).toBe(403);
  expect((await api.pedir("GET", "/usuarios", undefined, cookie)).status).toBe(403);
});

test("sem login não cadastra nem lista usuários", async () => {
  expect((await api.pedir("POST", "/usuarios", bia)).status).toBe(401);
  expect((await api.pedir("GET", "/usuarios")).status).toBe(401);
});

test("e-mail já cadastrado responde 409", async () => {
  const admin = await api.entrarComo("admin");
  const res = await api.pedir("POST", "/usuarios", { ...bia, email: "ADMIN@empresa.com" }, admin);
  expect(res.status).toBe(409);
});

test.each([
  ["nome", "  "],
  ["nome", "a\u0000b"],
  ["email", "nao-e-email"],
  ["perfil", "chefe"],
  ["senha", "1234567"],
])("%s inválido responde 422 sem devolver o valor enviado", async (campo, valor) => {
  const admin = await api.entrarComo("admin");
  const res = await api.pedir("POST", "/usuarios", { ...bia, [campo]: valor }, admin);
  expect(res.status).toBe(422);
  expect(await res.json()).toEqual({ erro: "Dados inválidos", campos: [campo] });
});
