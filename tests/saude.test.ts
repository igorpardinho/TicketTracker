import { afterAll, beforeAll, expect, spyOn, test } from "bun:test";
import { connect, createServer, type Socket } from "node:net";
import { createApp } from "../src/app";
import { createDb } from "../src/db";
import { abrirBancoDeTeste } from "./helpers/banco";

let banco: Awaited<ReturnType<typeof abrirBancoDeTeste>>;

beforeAll(async () => {
  banco = await abrirBancoDeTeste("saude");
});
afterAll(() => banco?.fechar());

const consultar = (app: ReturnType<typeof createApp>) => app.handle(new Request("http://localhost/health"));

// Fica entre a API e o Postgres. Mudo, aceita a conexão e não responde.
async function abrirIntermediario() {
  const destino = new URL(banco.url);
  const abertos = new Set<Socket>();
  let mudo = true;
  let conexoes = 0;
  const servidor = createServer((cliente) => {
    conexoes++;
    abertos.add(cliente);
    cliente.on("error", () => {});
    if (mudo) return;
    const real = connect(Number(destino.port || 5432), destino.hostname);
    abertos.add(real);
    real.on("error", () => cliente.destroy());
    cliente.pipe(real).pipe(cliente);
  });
  await new Promise<void>((pronto) => servidor.listen(0, "127.0.0.1", pronto));
  const endereco = servidor.address();
  if (!endereco || typeof endereco === "string") throw new Error("sem porta");
  const url = new URL(banco.url);
  url.hostname = "127.0.0.1";
  url.port = String(endereco.port);
  const derrubar = () => {
    for (const conexao of abertos) conexao.destroy();
    abertos.clear();
  };
  return {
    url: url.href,
    conexoes: () => conexoes,
    voltar() {
      mudo = false;
      derrubar();
    },
    fechar() {
      derrubar();
      servidor.close();
    },
  };
}

test("com o banco no ar, responde ok", async () => {
  const res = await consultar(createApp({ db: banco.db, cookieSeguro: true }));
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ status: "ok" });
});

test("com o banco fora, responde 503 e deixa o motivo só no log", async () => {
  const log = spyOn(console, "error").mockImplementation(() => {});
  const { db } = createDb("postgres://ninguem@127.0.0.1:1/nada");
  const res = await consultar(createApp({ db, cookieSeguro: true }));
  const texto = log.mock.calls.flat().join("\n");
  log.mockRestore();
  expect(res.status).toBe(503);
  expect(await res.json()).toEqual({ status: "indisponivel" });
  expect(texto).toContain("GET /health");
  expect(texto).toContain("ECONNREFUSED");
});

test("com o banco mudo, desiste em cerca de 2 segundos e se recupera quando ele volta", async () => {
  const log = spyOn(console, "error").mockImplementation(() => {});
  const intermediario = await abrirIntermediario();
  const { db, client } = createDb(intermediario.url);
  const app = createApp({ db, cookieSeguro: true });
  try {
    const inicio = performance.now();
    expect((await consultar(app)).status).toBe(503);
    expect(performance.now() - inicio).toBeWithin(1_500, 3_000);

    intermediario.voltar();
    let status = 503;
    for (let i = 0; i < 10 && status !== 200; i++) {
      status = (await consultar(app)).status;
      if (status !== 200) await Bun.sleep(200);
    }
    expect(status).toBe(200);
  } finally {
    await client.end({ timeout: 5 });
    intermediario.fechar();
    log.mockRestore();
  }
}, 10_000);

test("com o banco mudo, muitas consultas juntas ocupam uma conexão só", async () => {
  const log = spyOn(console, "error").mockImplementation(() => {});
  const intermediario = await abrirIntermediario();
  const { db, client } = createDb(intermediario.url);
  const app = createApp({ db, cookieSeguro: true });
  try {
    const respostas = await Promise.all(Array.from({ length: 20 }, () => consultar(app)));
    expect(respostas.every(({ status }) => status === 503)).toBe(true);
    expect(intermediario.conexoes()).toBe(1);
  } finally {
    intermediario.voltar();
    await client.end({ timeout: 5 });
    intermediario.fechar();
    log.mockRestore();
  }
}, 10_000);
