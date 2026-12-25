import { t } from "elysia";
import { textoModel } from "../model";

export const novoComentarioModel = t.Object({
  texto: textoModel(5000),
  interno: t.Optional(t.Boolean()),
});

export const comentarioModel = t.Object({
  id: t.Integer(),
  texto: t.String(),
  interno: t.Boolean(),
  dataCriacao: t.String({ format: "date-time" }),
  autor: t.Object({ id: t.Integer(), nome: t.String() }),
});
