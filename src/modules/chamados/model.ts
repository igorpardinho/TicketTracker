import { t } from "elysia";
import { statusChamado } from "../../db/schema";

const statusModel = t.UnionEnum(statusChamado.enumValues);

export const novoChamadoModel = t.Object({
  titulo: t.String({ pattern: "\\S", maxLength: 200 }),
  descricao: t.String({ pattern: "\\S", maxLength: 5000 }),
});

export const mudancaDeStatusModel = t.Object({ status: statusModel });

// O máximo é o do tipo integer do Postgres.
export const idModel = t.Object({ id: t.Integer({ minimum: 1, maximum: 2_147_483_647 }) });

export const chamadoModel = t.Object({
  id: t.Integer(),
  titulo: t.String(),
  descricao: t.String(),
  status: statusModel,
  dataCriacao: t.String({ format: "date-time" }),
  usuario: t.Object({ id: t.Integer(), nome: t.String() }),
});
