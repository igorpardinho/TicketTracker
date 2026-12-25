import { expect, spyOn, test } from "bun:test";
import { createApp } from "../src/app";
import { createDb } from "../src/db";

// A conexão só é aberta na primeira consulta, e estas rotas não consultam o banco.
const { db } = createDb("postgres://ninguem@127.0.0.1:1/nada");

const get = (path: string) => createApp({ db, cookieSeguro: true }).handle(new Request(`http://localhost${path}`));

test("GET /health responde ok", async () => {
  const res = await get("/health");
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ status: "ok" });
});

test("a documentação OpenAPI descreve /health", async () => {
  const res = await get("/openapi/json");
  expect(res.status).toBe(200);
  const spec = (await res.json()) as { paths: Record<string, unknown> };
  expect(spec.paths).toHaveProperty("/health");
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
