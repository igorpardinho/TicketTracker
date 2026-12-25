import { sql } from "drizzle-orm";
import { boolean, index, integer, pgEnum, pgTable, primaryKey, text, timestamp, uniqueIndex, uuid, varchar } from "drizzle-orm/pg-core";

export const perfil = pgEnum("perfil", ["solicitante", "atendente", "admin"]);
export const statusChamado = pgEnum("status_chamado", ["aberto", "em_andamento", "resolvido", "fechado"]);

export const usuarios = pgTable(
  "usuarios",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    nome: text().notNull(),
    email: varchar({ length: 255 }).notNull(),
    perfil: perfil().notNull(),
    senhaHash: text("senha_hash").notNull(),
    ativo: boolean().notNull().default(true),
  },
  (t) => [uniqueIndex("usuarios_email_unico").on(sql`lower(${t.email})`)],
);

// Criada por quem envia, para um reenvio devolver o que já foi gravado. É única por pessoa.
const chaveIdempotencia = () => uuid("chave_idempotencia");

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
    chaveIdempotencia: chaveIdempotencia(),
  },
  (t) => [
    index("chamados_usuario_id_idx").on(t.usuarioId),
    uniqueIndex("chamados_chave_unica").on(t.usuarioId, t.chaveIdempotencia),
  ],
);

export const sessoes = pgTable(
  "sessoes",
  {
    // SHA-256 do token: quem ler o banco não consegue usar a sessão.
    tokenHash: text("token_hash").primaryKey(),
    usuarioId: integer("usuario_id")
      .notNull()
      .references(() => usuarios.id, { onDelete: "cascade" }),
    expiraEm: timestamp("expira_em", { withTimezone: true }).notNull(),
  },
  (t) => [index("sessoes_usuario_id_idx").on(t.usuarioId)],
);

// Erros de senha recentes, por conta e endereço de rede. Vazio quer dizer "todos": sem e-mail, é a soma do endereço;
// sem origem, a soma da conta. A linha some quando o prazo vence.
export const tentativasLogin = pgTable(
  "tentativas_login",
  {
    email: text().notNull(),
    origem: text().notNull().default(""),
    tentativas: integer().notNull(),
    expiraEm: timestamp("expira_em", { withTimezone: true }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.email, t.origem] })],
);

export const comentarios = pgTable(
  "comentarios",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    chamadoId: integer("chamado_id")
      .notNull()
      .references(() => chamados.id, { onDelete: "restrict" }),
    autorId: integer("autor_id")
      .notNull()
      .references(() => usuarios.id, { onDelete: "restrict" }),
    texto: text().notNull(),
    // Interno: visível só para atendente e admin.
    interno: boolean().notNull().default(false),
    dataCriacao: timestamp("data_criacao", { withTimezone: true }).notNull().defaultNow(),
    chaveIdempotencia: chaveIdempotencia(),
  },
  (t) => [
    index("comentarios_chamado_id_idx").on(t.chamadoId),
    uniqueIndex("comentarios_chave_unica").on(t.autorId, t.chaveIdempotencia),
  ],
);
