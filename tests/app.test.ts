import { expect, spyOn, test } from "bun:test";
import { createApp } from "../src/app";
import { createDb } from "../src/db";

// A conexão só é aberta na primeira consulta, e estas rotas não consultam o banco.
const { db } = createDb("postgres://ninguem@127.0.0.1:1/nada");

const get = (path: string, documentacao = false) =>
  createApp({ db, cookieSeguro: true, documentacao }).handle(new Request(`http://localhost${path}`));

test("a documentação OpenAPI descreve /health", async () => {
  const res = await get("/openapi/json", true);
  expect(res.status).toBe(200);
  const spec = (await res.json()) as { paths: Record<string, unknown> };
  expect(spec.paths).toHaveProperty("/health");
});

test("sem pedir, a documentação não é publicada", async () => {
  expect((await get("/openapi")).status).toBe(404);
  expect((await get("/openapi/json")).status).toBe(404);
});

test("rota inexistente responde 404", async () => {
  expect((await get("/nao-existe")).status).toBe(404);
});

const login = (body: string) =>
  createApp({ db, cookieSeguro: true }).handle(
    new Request("http://localhost/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
    }),
  );

test("JSON malformado responde 400", async () => {
  expect((await login("{")).status).toBe(400);
});

test("falha inesperada responde 500 sem expor detalhes", async () => {
  const log = spyOn(console, "error").mockImplementation(() => {});
  const res = await login(JSON.stringify({ email: "ana@empresa.com", senha: "qualquer" }));
  expect(res.status).toBe(500);
  expect(await res.json()).toEqual({ erro: "Erro interno" });
  expect(log).toHaveBeenCalled();
  log.mockRestore();
});

test("o log de uma falha no banco não traz token, hash, e-mail nem outro valor enviado", async () => {
  const log = spyOn(console, "error").mockImplementation(() => {});
  const token = "token-secreto";
  await createApp({ db, cookieSeguro: true }).handle(
    new Request("http://localhost/auth/eu?busca=segredo", { headers: { cookie: `sessao=${token}` } }),
  );
  await login(JSON.stringify({ email: "ana@empresa.com", senha: "qualquer" }));
  const texto = log.mock.calls.map((partes) => Bun.inspect(partes)).join("\n");
  log.mockRestore();
  // Ainda precisa dizer o que falhou e onde.
  expect(texto).toContain("GET /auth/eu");
  expect(texto).toContain("ECONNREFUSED");
  for (const segredo of [token, new Bun.CryptoHasher("sha256").update(token).digest("hex"), "ana@empresa.com", "segredo"]) {
    expect(texto).not.toContain(segredo);
  }
});

test("toda resposta leva os cabeçalhos de segurança", async () => {
  for (const caminho of ["/health", "/nao-existe", "/auth/eu"]) {
    const { headers } = await get(caminho);
    expect(headers.get("x-content-type-options")).toBe("nosniff");
    expect(headers.get("x-frame-options")).toBe("DENY");
    expect(headers.get("referrer-policy")).toBe("same-origin");
    expect(headers.get("strict-transport-security")).toBe("max-age=31536000");
  }
});

test("sem HTTPS, não pede ao navegador para exigir HTTPS", async () => {
  const res = await createApp({ db, cookieSeguro: false }).handle(new Request("http://localhost/health"));
  expect(res.headers.has("strict-transport-security")).toBe(false);
});

test("requisição que se declara grande demais responde 413 antes de ser lida", async () => {
  const res = await createApp({ db, cookieSeguro: true }).handle(
    new Request("http://localhost/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json", "content-length": "200000" },
      body: "{}",
    }),
  );
  expect(res.status).toBe(413);
  expect(await res.json()).toEqual({ erro: "Requisição grande demais" });
});

test("o servidor recusa requisição grande demais, tenha ou não o tamanho declarado", async () => {
  // Porta livre: este limite é do servidor, e só existe com ele no ar.
  const app = createApp({ db, cookieSeguro: true }).listen(0);
  try {
    const enviar = (body: string | ReadableStream) =>
      fetch(`http://localhost:${app.server!.port}/auth/login`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body,
      });
    const grande = JSON.stringify({ email: "ana@empresa.com", senha: "x".repeat(200_000) });
    expect((await enviar(grande)).status).toBe(413);
    expect((await enviar(new Blob([grande]).stream())).status).toBe(413);
    // O maior comentário possível, com todos os caracteres escapados, ainda cabe.
    const maior = JSON.stringify({ texto: "x" }).replace("x", "\\ud83d\\ude00".repeat(5000));
    expect((await enviar(maior)).status).toBe(422);
  } finally {
    await app.stop(true);
  }
});

test("a instalação normal não tem as rotas da demonstração", async () => {
  const app = createApp({ db, cookieSeguro: true });
  for (const [metodo, caminho] of [
    ["POST", "/demonstracao/entrar"],
    ["GET", "/demonstracao"],
    ["POST", "/demonstracao/recomecar"],
    ["GET", "/demonstracao/limpeza"],
  ] as const) {
    const res = await app.handle(new Request(`http://localhost${caminho}`, { method: metodo }));
    expect(res.status).toBe(404);
  }
});

test("nada da instalação normal importa a demonstração", async () => {
  const arquivos = await Array.fromAsync(new Bun.Glob("src/**/*.ts").scan("."));
  const normais = arquivos.filter((arquivo) => !arquivo.startsWith("src/demonstracao/") && arquivo !== "src/vercel.ts");
  expect(normais.length).toBeGreaterThan(10);
  for (const arquivo of normais) expect(await Bun.file(arquivo).text()).not.toMatch(/from ".*demonstracao/);
});
