import { afterAll, afterEach, beforeAll, expect, test } from "bun:test";
import { readdir } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import postgres from "postgres";
import { migrar, TRAVA } from "../../src/db/migrar";
import { loadEnv } from "../../src/env";

const RAIZ = join(import.meta.dir, "../..");
const BANCO = "ticket_tracker_test_migrar";
const urlDoTeste = new URL(loadEnv(process.env).databaseUrl);
urlDoTeste.pathname = `/${BANCO}`;
const url = urlDoTeste.href;

// Aqui o banco começa vazio, então não serve o `abrirBancoDeTeste`, que já aplica as migrations.
let admin: postgres.Sql;
// `async` com `await`: a consulta do postgres.js só roda quando alguém a aguarda, e o afterEach não faz isso.
async function apagar() {
  await admin.unsafe(`DROP DATABASE IF EXISTS ${BANCO} WITH (FORCE)`);
}
async function criarVazio() {
  await apagar();
  await admin.unsafe(`CREATE DATABASE ${BANCO}`);
}

beforeAll(() => {
  admin = postgres(loadEnv(process.env).databaseUrl, { max: 1, onnotice: () => {} });
});
afterEach(apagar);
afterAll(() => admin.end());

async function rodar(banco = url, cwd = RAIZ) {
  const processo = Bun.spawn(["bun", join(RAIZ, "scripts/migrar.ts")], {
    cwd,
    env: { ...process.env, DATABASE_URL: banco },
    stdout: "pipe",
    stderr: "pipe",
  });
  const [saida, erro, codigo] = await Promise.all([
    new Response(processo.stdout).text(),
    new Response(processo.stderr).text(),
    processo.exited,
  ]);
  return { texto: saida + erro, codigo };
}

async function aplicadas() {
  const sql = postgres(url, { max: 1 });
  const [linha] = await sql<{ total: number }[]>`select count(*)::int as total from drizzle.__drizzle_migrations`;
  await sql.end();
  return linha!.total;
}

const existentes = async () => (await readdir(join(RAIZ, "drizzle"))).filter((nome) => nome.endsWith(".sql")).length;

test("aplica todas as migrations em um banco vazio", async () => {
  await criarVazio();
  expect(await rodar()).toEqual({ codigo: 0, texto: "Migrations aplicadas.\n" });
  expect(await aplicadas()).toBe(await existentes());
});

test("rodar de novo não muda nada", async () => {
  await criarVazio();
  expect([(await rodar()).codigo, (await rodar()).codigo]).toEqual([0, 0]);
  expect(await aplicadas()).toBe(await existentes());
});

test("duas execuções ao mesmo tempo terminam bem", async () => {
  await criarVazio();
  const execucoes = await Promise.all([rodar(), rodar()]);
  expect(execucoes.map(({ codigo }) => codigo)).toEqual([0, 0]);
  expect(await aplicadas()).toBe(await existentes());
});

test("funciona a partir de outra pasta", async () => {
  await criarVazio();
  expect((await rodar(url, tmpdir())).codigo).toBe(0);
  expect(await aplicadas()).toBe(await existentes());
});

test("sem banco, termina com erro e não mostra a senha", async () => {
  const { codigo, texto } = await rodar("postgres://ninguem:senha-do-banco@127.0.0.1:1/nada");
  expect(codigo).toBe(1);
  expect(texto).toContain("ECONNREFUSED");
  expect(texto).not.toContain("senha-do-banco");
});

test("com a trava presa, desiste em vez de esperar para sempre", async () => {
  await criarVazio();
  const outra = postgres(url, { max: 1 });
  try {
    await outra`select pg_advisory_lock(${TRAVA})`;
    await expect(migrar(url, { esperaMs: 300 })).rejects.toThrow("outra migração");
  } finally {
    await outra.end();
  }
});

test("com um servidor que só fecha as conexões, desiste em vez de insistir para sempre", async () => {
  const servidor = createServer((conexao) => conexao.destroy());
  await new Promise<void>((pronto) => servidor.listen(0, "127.0.0.1", pronto));
  const endereco = servidor.address();
  if (!endereco || typeof endereco === "string") throw new Error("sem porta");
  try {
    await expect(migrar(`postgres://ninguem@127.0.0.1:${endereco.port}/nada`, { esperaMs: 300 })).rejects.toThrow("não respondeu");
  } finally {
    servidor.close();
  }
});
