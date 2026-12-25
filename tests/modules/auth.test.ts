import { afterAll, beforeAll, beforeEach, expect, test } from "bun:test";
import { and, eq } from "drizzle-orm";
import { createApp } from "../../src/app";
import { sessoes, tentativasLogin } from "../../src/db/schema";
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
    ativo: true,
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

const entrar = (email: string, senha: string) => api.pedir("POST", "/auth/login", { email, senha });
const trocarSenha = (senhaAtual: string, novaSenha: string, cookie?: string) =>
  api.pedir("POST", "/auth/senha", { senhaAtual, novaSenha }, cookie);

async function errarSenha(email: string, vezes: number) {
  const respostas = await Promise.all(Array.from({ length: vezes }, () => entrar(email, "errada")));
  return respostas.map((r) => r.status).sort();
}

test("depois de 5 erros, bloqueia até a senha certa e informa quando tentar de novo", async () => {
  await api.entrarComo("admin");
  expect(await errarSenha("admin@empresa.com", 5)).toEqual([401, 401, 401, 401, 401]);

  // Trocar maiúsculas não contorna o bloqueio.
  const res = await entrar("ADMIN@empresa.com", SENHA);
  expect(res.status).toBe(429);
  expect(res.headers.get("set-cookie")).toBeNull();
  const espera = Number(res.headers.get("retry-after"));
  expect(espera).toBeGreaterThan(14 * 60);
  expect(espera).toBeLessThanOrEqual(15 * 60);
});

test("tentativas simultâneas não passam do limite", async () => {
  await api.entrarComo("admin");
  expect(await errarSenha("admin@empresa.com", 8)).toEqual([401, 401, 401, 401, 401, 429, 429, 429]);
});

test("e-mail inexistente também é bloqueado, para não revelar quem tem conta", async () => {
  await errarSenha("ninguem@empresa.com", 5);
  expect((await entrar("ninguem@empresa.com", "errada")).status).toBe(429);
});

test("o bloqueio de uma conta não afeta as outras", async () => {
  await api.entrarComo("admin");
  await errarSenha("ninguem@empresa.com", 5);
  expect((await entrar("admin@empresa.com", SENHA)).status).toBe(200);
});

test("o bloqueio acaba quando o prazo vence", async () => {
  await api.entrarComo("admin");
  await errarSenha("admin@empresa.com", 5);
  await banco.db.update(tentativasLogin).set({ expiraEm: new Date(Date.now() - 1000) });
  expect((await entrar("admin@empresa.com", SENHA)).status).toBe(200);
});

test("entrar com sucesso zera a contagem", async () => {
  await api.entrarComo("admin");
  await errarSenha("admin@empresa.com", 4);
  expect((await entrar("admin@empresa.com", SENHA)).status).toBe(200);
  expect((await entrar("admin@empresa.com", "errada")).status).toBe(401);
  expect((await entrar("admin@empresa.com", SENHA)).status).toBe(200);
});

test("trocar a senha: a nova entra, a antiga não", async () => {
  const cookie = await api.entrarComo("solicitante");
  expect((await trocarSenha(SENHA, "nova-senha-1", cookie)).status).toBe(204);
  expect((await entrar("solicitante@empresa.com", SENHA)).status).toBe(401);
  expect((await entrar("solicitante@empresa.com", "nova-senha-1")).status).toBe(200);
});

test("trocar a senha encerra só as outras sessões da própria pessoa", async () => {
  const atual = await api.entrarComo("solicitante");
  const deOutraPessoa = await api.entrarComo("admin");
  const outra = (await entrar("solicitante@empresa.com", SENHA)).headers.get("set-cookie")!.split(";")[0]!;
  await trocarSenha(SENHA, "nova-senha-1", atual);

  const status = async (cookie: string) => (await api.pedir("GET", "/auth/eu", undefined, cookie)).status;
  expect(await status(atual)).toBe(200);
  expect(await status(outra)).toBe(401);
  expect(await status(deOutraPessoa)).toBe(200);
});

test("login com caractere NUL no e-mail responde 422", async () => {
  const res = await entrar("a\u0000b@empresa.com", SENHA);
  expect(res.status).toBe(422);
  expect(await res.json()).toEqual({ erro: "Dados inválidos", campos: ["email"] });
});

test("senha atual errada não troca a senha e conta para o limite", async () => {
  const cookie = await api.entrarComo("solicitante");
  for (let i = 0; i < 5; i++) {
    expect((await trocarSenha("errada", "nova-senha-1", cookie)).status).toBe(403);
  }
  expect((await trocarSenha(SENHA, "nova-senha-1", cookie)).status).toBe(429);
  await banco.db.delete(tentativasLogin);
  expect((await entrar("solicitante@empresa.com", SENHA)).status).toBe(200);
});

test("trocar a senha exige login e uma senha nova válida", async () => {
  expect((await trocarSenha(SENHA, "nova-senha-1")).status).toBe(401);
  const cookie = await api.entrarComo("solicitante");
  const res = await trocarSenha(SENHA, "1234567", cookie);
  expect(res.status).toBe(422);
  expect(await res.json()).toEqual({ erro: "Dados inválidos", campos: ["novaSenha"] });
});

const entrarDe = (origem: string, email: string, senha: string) =>
  api.pedir("POST", "/auth/login", { email, senha }, undefined, origem);

test("quem erra a senha de outra pessoa não a impede de entrar de outro endereço", async () => {
  await api.entrarComo("admin");
  for (let i = 0; i < 5; i++) await entrarDe("203.0.113.9", "admin@empresa.com", "errada");
  expect((await entrarDe("203.0.113.9", "admin@empresa.com", SENHA)).status).toBe(429);
  expect((await entrarDe("198.51.100.7", "admin@empresa.com", SENHA)).status).toBe(200);
});

test("vale o endereço que o proxy acrescentou, não o que a pessoa inventou", async () => {
  await api.entrarComo("admin");
  for (let i = 0; i < 5; i++) await entrarDe(`10.0.0.${i}, 203.0.113.9`, "admin@empresa.com", "errada");
  expect((await entrarDe("10.0.0.99, 203.0.113.9", "admin@empresa.com", SENHA)).status).toBe(429);
});

test("sem proxy confiável, o endereço informado na requisição é ignorado", async () => {
  const direta = createApp({ db: banco.db, cookieSeguro: true });
  const tentar = (origem: string) =>
    direta.handle(new Request("http://localhost/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": origem },
      body: JSON.stringify({ email: "ninguem@empresa.com", senha: "errada" }),
    }));
  for (let i = 0; i < 5; i++) expect((await tentar(`10.0.0.${i}`)).status).toBe(401);
  expect((await tentar("10.0.0.99")).status).toBe(429);
});

test("endereços IPv6 da mesma rede contam como um só", async () => {
  for (let i = 1; i <= 5; i++) await entrarDe(`2001:db8:1:2::${i}`, "ninguem@empresa.com", "errada");
  expect((await entrarDe("2001:db8:1:2:ffff::1", "ninguem@empresa.com", "errada")).status).toBe(429);
  expect((await entrarDe("2001:db8:1:3::1", "ninguem@empresa.com", "errada")).status).toBe(401);
});

const daquiAPouco = () => new Date(Date.now() + 60_000);

test("um endereço tem limite de erros somando todas as contas", async () => {
  await api.entrarComo("admin");
  await banco.db.insert(tentativasLogin).values({ email: "", origem: "203.0.113.9", tentativas: 30, expiraEm: daquiAPouco() });
  const res = await entrarDe("203.0.113.9", "admin@empresa.com", SENHA);
  expect(res.status).toBe(429);
  expect(Number(res.headers.get("retry-after"))).toBeWithin(1, 61);
  expect((await entrarDe("198.51.100.7", "admin@empresa.com", SENHA)).status).toBe(200);
});

test("uma conta tem limite de erros somando todos os endereços", async () => {
  await api.entrarComo("admin");
  await banco.db.insert(tentativasLogin).values({ email: "admin@empresa.com", origem: "", tentativas: 100, expiraEm: daquiAPouco() });
  expect((await entrarDe("198.51.100.7", "admin@empresa.com", SENHA)).status).toBe(429);
});

test("insistir depois do bloqueio não aproxima a conta do limite geral", async () => {
  for (let i = 0; i < 12; i++) await entrarDe("203.0.113.9", "ninguem@empresa.com", "errada");
  const [conta] = await banco.db.select().from(tentativasLogin)
    .where(and(eq(tentativasLogin.email, "ninguem@empresa.com"), eq(tentativasLogin.origem, "")));
  expect(conta!.tentativas).toBe(5);
});

test("entrar com sucesso não gasta o limite do endereço nem o da conta", async () => {
  await api.entrarComo("admin");
  for (let i = 0; i < 3; i++) await entrarDe("203.0.113.9", "admin@empresa.com", SENHA);
  const restantes = await banco.db.select({ tentativas: tentativasLogin.tentativas }).from(tentativasLogin);
  expect(restantes.every(({ tentativas }) => tentativas === 0)).toBe(true);
});
