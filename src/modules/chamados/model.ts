import { t } from "elysia";
import { statusChamado } from "../../db/schema";
import { textoModel } from "../model";

const statusModel = t.UnionEnum(statusChamado.enumValues);

export const novoChamadoModel = t.Object({
  titulo: textoModel(200),
  descricao: textoModel(5000),
});

export const mudancaDeStatusModel = t.Object({ status: statusModel });

export const chamadoModel = t.Object({
  id: t.Integer(),
  titulo: t.String(),
  descricao: t.String(),
  status: statusModel,
  dataCriacao: t.String({ format: "date-time" }),
  usuario: t.Object({ id: t.Integer(), nome: t.String() }),
});
