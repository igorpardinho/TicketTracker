import { sql } from "drizzle-orm";
import { Elysia, t } from "elysia";
import type { Db } from "./db";
import { resumirErro } from "./log";

const PRAZO_MS = 2_000;

// Um banco que aceita a conexão e não responde deixaria a consulta pendurada; o prazo evita isso.
async function consultarBanco(db: Db) {
  const { promise: prazo, reject } = Promise.withResolvers<never>();
  const relogio = setTimeout(() => reject(new Error(`o banco não respondeu em ${PRAZO_MS} ms`)), PRAZO_MS);
  try {
    await Promise.race([db.execute(sql`select 1`), prazo]);
  } finally {
    clearTimeout(relogio);
  }
}

export const saude = (db: Db) =>
  new Elysia().get("/health", async ({ status }) => {
    try {
      await consultarBanco(db);
      return { status: "ok" as const };
    } catch (error) {
      console.error(`GET /health ${resumirErro(error)}`);
      return status(503, { status: "indisponivel" as const });
    }
  }, {
    response: { 200: t.Object({ status: t.Literal("ok") }), 503: t.Object({ status: t.Literal("indisponivel") }) },
    detail: { summary: "Indica se a API está no ar e alcança o banco" },
  });
