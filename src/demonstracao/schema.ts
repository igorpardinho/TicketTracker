import { sql } from "drizzle-orm";
import { boolean, index, pgTable, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

// Tabelas do banco de controle da demonstração. As do sistema ficam em `src/db/schema.ts`, no banco de cada visita.

export const modelos = pgTable(
  "modelos",
  {
    banco: text().primaryKey(),
    criadoEm: timestamp("criado_em", { withTimezone: true }).notNull(),
    ativo: boolean().notNull(),
  },
  (t) => [uniqueIndex("modelos_ativo_unico").on(t.ativo).where(sql`${t.ativo}`)],
);

export const visitas = pgTable(
  "visitas",
  {
    // SHA-256 do código que vai no cookie: quem ler este banco não consegue entrar na visita.
    codigoHash: text("codigo_hash").primaryKey(),
    banco: text().notNull().unique(),
    modelo: text()
      .notNull()
      .references(() => modelos.banco, { onDelete: "restrict" }),
    // HMAC do endereço de rede, para o limite por hora.
    origem: text().notNull(),
    criadaEm: timestamp("criada_em", { withTimezone: true }).notNull().defaultNow(),
    expiraEm: timestamp("expira_em", { withTimezone: true }).notNull(),
    // Falso enquanto o banco está sendo copiado: a vaga já conta, mas a visita ainda não vale.
    pronta: boolean().notNull().default(false),
    // Recomeçada ou de uma versão anterior. A linha fica até vencer, para continuar contando no limite por hora.
    encerradaEm: timestamp("encerrada_em", { withTimezone: true }),
  },
  (t) => [index("visitas_origem_idx").on(t.origem, t.criadaEm), index("visitas_expira_em_idx").on(t.expiraEm)],
);
