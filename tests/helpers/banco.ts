import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { createDb } from "../../src/db";
import { chamados, sessoes, usuarios } from "../../src/db/schema";
import { loadEnv } from "../../src/env";

// Banco próprio dos testes, recriado por arquivo; o de desenvolvimento não é tocado.
const TEST_DB = "ticket_tracker_test";

export async function abrirBancoDeTeste() {
  const adminUrl = loadEnv(process.env).databaseUrl;
  const testUrl = new URL(adminUrl);
  if (testUrl.pathname === `/${TEST_DB}`) {
    throw new Error(`DATABASE_URL não pode apontar para ${TEST_DB}`);
  }
  testUrl.pathname = `/${TEST_DB}`;

  const admin = postgres(adminUrl, { max: 1, onnotice: () => {} });
  await admin.unsafe(`DROP DATABASE IF EXISTS ${TEST_DB} WITH (FORCE)`);
  await admin.unsafe(`CREATE DATABASE ${TEST_DB}`);
  await admin.end();

  const { db, client } = createDb(testUrl.href);
  await migrate(db, { migrationsFolder: "drizzle" });

  return {
    db,
    url: testUrl.href,
    fechar: () => client.end(),
    async limpar() {
      await db.delete(chamados);
      await db.delete(sessoes);
      await db.delete(usuarios);
    },
  };
}
