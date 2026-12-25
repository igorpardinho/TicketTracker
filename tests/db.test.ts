import { afterAll, beforeAll, beforeEach, expect, test } from "bun:test";
import { eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { createDb } from "../src/db";
import { chamados, usuarios } from "../src/db/schema";
import { loadEnv } from "../src/env";

// Banco próprio dos testes, recriado a cada execução; o de desenvolvimento não é tocado.
const TEST_DB = "ticket_tracker_test";
const adminUrl = loadEnv(process.env).databaseUrl;
const testUrl = new URL(adminUrl);
testUrl.pathname = `/${TEST_DB}`;

let conn: ReturnType<typeof createDb>;

beforeAll(async () => {
  if (new URL(adminUrl).pathname === testUrl.pathname) {
    throw new Error(`DATABASE_URL não pode apontar para ${TEST_DB}`);
  }
  const admin = postgres(adminUrl, { max: 1, onnotice: () => {} });
  await admin.unsafe(`DROP DATABASE IF EXISTS ${TEST_DB} WITH (FORCE)`);
  await admin.unsafe(`CREATE DATABASE ${TEST_DB}`);
  await admin.end();
  conn = createDb(testUrl.href);
  await migrate(conn.db, { migrationsFolder: "drizzle" });
});

afterAll(() => conn?.client.end());

beforeEach(async () => {
  await conn.db.delete(chamados);
  await conn.db.delete(usuarios);
});

async function criarUsuario(email = "ana@empresa.com") {
  const [usuario] = await conn.db
    .insert(usuarios)
    .values({ nome: "Ana", email, perfil: "solicitante" })
    .returning();
  return usuario!;
}

// Devolve o código de erro do Postgres, ou undefined se a operação passou.
async function codigoDoErro(operacao: PromiseLike<unknown>) {
  try {
    await operacao;
  } catch (error) {
    return ((error as Error).cause as { code?: string } | undefined)?.code ?? String(error);
  }
}

test("chamado nasce aberto e com o instante de criação", async () => {
  const { id } = await criarUsuario();
  const [chamado] = await conn.db
    .insert(chamados)
    .values({ titulo: "Impressora", descricao: "Não liga", usuarioId: id })
    .returning();
  expect(chamado!.status).toBe("aberto");
  expect(chamado!.dataCriacao).toBeInstanceOf(Date);
  expect(Math.abs(Date.now() - chamado!.dataCriacao.getTime())).toBeLessThan(60_000);
});

test("rejeita e-mail repetido, ignorando maiúsculas", async () => {
  await criarUsuario("ana@empresa.com");
  expect(await codigoDoErro(criarUsuario("Ana@Empresa.com"))).toBe("23505");
});

test("rejeita chamado de usuário inexistente", async () => {
  const insert = conn.db.insert(chamados).values({ titulo: "x", descricao: "x", usuarioId: 999_999 });
  expect(await codigoDoErro(insert)).toBe("23503");
});

test("rejeita status fora da lista", async () => {
  const { id } = await criarUsuario();
  const insert = conn.db
    .insert(chamados)
    .values({ titulo: "x", descricao: "x", usuarioId: id, status: "invalido" as "aberto" });
  expect(await codigoDoErro(insert)).toBe("22P02");
});

test("não exclui usuário com chamados", async () => {
  const { id } = await criarUsuario();
  await conn.db.insert(chamados).values({ titulo: "x", descricao: "x", usuarioId: id });
  expect(await codigoDoErro(conn.db.delete(usuarios).where(eq(usuarios.id, id)))).toMatch(/^(23001|23503)$/);
  expect(await conn.db.select().from(chamados)).toHaveLength(1);
});
