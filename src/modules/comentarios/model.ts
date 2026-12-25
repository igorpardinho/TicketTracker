import { t } from "elysia";

export const novoComentarioModel = t.Object({
  texto: t.String({ pattern: "\\S", maxLength: 5000 }),
  interno: t.Optional(t.Boolean()),
});

export const comentarioModel = t.Object({
  id: t.Integer(),
  texto: t.String(),
  interno: t.Boolean(),
  dataCriacao: t.String({ format: "date-time" }),
  autor: t.Object({ id: t.Integer(), nome: t.String() }),
});
