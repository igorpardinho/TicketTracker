import { sql } from "drizzle-orm";
import { Elysia, t } from "elysia";
import type { Db } from "./db";
import { resumirErro } from "./log";
import { comPrazo } from "./prazo";

const PRAZO_MS = 2_000;

export function saude(db: Pick<Db, "execute">) {
  // Quem chega durante uma consulta espera por ela: com o banco mudo, chamadas repetidas ocupariam todas as conexões.
  let emAndamento: Promise<unknown> | undefined;
  const consultarBanco = () =>
    (emAndamento ??= comPrazo(db.execute(sql`select 1`), PRAZO_MS, `O banco não respondeu em ${PRAZO_MS / 1000} s`).finally(
      () => (emAndamento = undefined),
    ));

  return new Elysia().get("/health", async ({ status }) => {
    try {
      await consultarBanco();
      return { status: "ok" as const };
    } catch (error) {
      console.error(`GET /health ${resumirErro(error)}`);
      return status(503, { status: "indisponivel" as const });
    }
  }, {
    response: { 200: t.Object({ status: t.Literal("ok") }), 503: t.Object({ status: t.Literal("indisponivel") }) },
    detail: { summary: "Indica se a API está no ar e alcança o banco" },
  });
}
