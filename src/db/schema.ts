import { sql } from "drizzle-orm";
import { index, integer, pgEnum, pgTable, text, timestamp, uniqueIndex, varchar } from "drizzle-orm/pg-core";

export const perfil = pgEnum("perfil", ["solicitante", "atendente", "admin"]);
export const statusChamado = pgEnum("status_chamado", ["aberto", "em_andamento", "resolvido", "fechado"]);

export const usuarios = pgTable(
  "usuarios",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    nome: text().notNull(),
    email: varchar({ length: 255 }).notNull(),
    perfil: perfil().notNull(),
  },
  (t) => [uniqueIndex("usuarios_email_unico").on(sql`lower(${t.email})`)],
);

export const chamados = pgTable(
  "chamados",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    titulo: text().notNull(),
    descricao: text().notNull(),
    status: statusChamado().notNull().default("aberto"),
    dataCriacao: timestamp("data_criacao", { withTimezone: true }).notNull().defaultNow(),
    usuarioId: integer("usuario_id")
      .notNull()
      .references(() => usuarios.id, { onDelete: "restrict" }),
  },
  (t) => [index("chamados_usuario_id_idx").on(t.usuarioId)],
);
