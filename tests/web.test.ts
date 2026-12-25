import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp } from "../src/app";
import { createDb } from "../src/db";
import { CAMINHOS } from "../web/src/lib/rotas";

// Estas rotas não consultam o banco, então a conexão nunca é aberta.
const { db } = createDb("postgres://ninguem@127.0.0.1:1/nada");

let raiz: string;
let web: string;

beforeAll(async () => {
  raiz = await mkdtemp(join(tmpdir(), "front-"));
  web = join(raiz, "dist");
  await Bun.write(join(raiz, "segredo.txt"), "segredo");
  await Bun.write(join(web, "index.html"), "<!doctype html><title>front</title>");
  await Bun.write(join(web, "assets/app-abc.js"), "console.log(1)");
});
afterAll(() => rm(raiz, { recursive: true }));

const get = (caminho: string, pasta: string | undefined = web) =>
  createApp({ db, cookieSeguro: true, documentacao: true, web: pasta }).handle(new Request(`http://localhost${caminho}`));

test.each(CAMINHOS)(
  "%s devolve a página do front, sem cache",
  async (caminho) => {
    const res = await get(caminho);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toStartWith("text/html");
    expect(res.headers.get("cache-control")).toBe("no-cache");
    expect(await res.text()).toContain("<title>front</title>");
  },
);

test("arquivos compilados ficam em cache por um ano", async () => {
  const res = await get("/assets/app-abc.js");
  expect(res.status).toBe(200);
  expect(res.headers.get("content-type")).toStartWith("text/javascript");
  expect(res.headers.get("cache-control")).toBe("public, max-age=31536000, immutable");
});

test.each(["/assets/nada.js", "/assets/..%2findex.html", "/assets/..%2f..%2fsegredo.txt", "/nao-existe"])(
  "%s responde 404 em JSON",
  async (caminho) => {
    const res = await get(caminho);
    expect(res.status).toBe(404);
    expect(res.headers.get("content-type")).toStartWith("application/json");
    expect(await res.json()).toEqual({ erro: "Rota não encontrada" });
  },
);

test("as rotas da API continuam respondendo JSON", async () => {
  const res = await get("/chamados");
  expect(res.status).toBe(401);
  expect(await res.json()).toEqual({ erro: "Faça login para continuar" });
});

test("sem a pasta do front, os endereços dele respondem 404", async () => {
  const app = createApp({ db, cookieSeguro: true });
  for (const caminho of ["/", "/fila", "/assets/app-abc.js"]) {
    expect((await app.handle(new Request(`http://localhost${caminho}`))).status).toBe(404);
  }
});

test("o front não aparece na documentação OpenAPI", async () => {
  const { paths } = (await (await get("/openapi/json")).json()) as { paths: Record<string, unknown> };
  expect(Object.keys(paths)).toContain("/health");
  expect(Object.keys(paths).filter((p) => p === "/" || p === "/fila" || p.startsWith("/assets"))).toEqual([]);
});

test("a página só aceita scripts e conexões do próprio endereço", async () => {
  const politica = (await get("/")).headers.get("content-security-policy") ?? "";
  expect(politica).toContain("default-src 'self'");
  expect(politica).toContain("frame-ancestors 'none'");
  expect(politica).not.toMatch(/script-src|unsafe-eval|https?:/);
});
