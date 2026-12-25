import { t } from "elysia";

// Parâmetro de rota comum aos módulos. O máximo é o do tipo integer do Postgres.
export const idModel = t.Object({ id: t.Integer({ minimum: 1, maximum: 2_147_483_647 }) });
