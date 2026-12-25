import { t } from "elysia";

// Parâmetro de rota comum aos módulos. O máximo é o do tipo integer do Postgres.
export const idModel = t.Object({ id: t.Integer({ minimum: 1, maximum: 2_147_483_647 }) });

// Texto obrigatório: exige um caractere visível e recusa NUL, que o Postgres não grava em colunas text.
export const textoModel = (maxLength: number) => t.String({ pattern: "^\\s*[^\\s\\u0000][^\\u0000]*$", maxLength });

// Cabeçalho das criações que a pessoa pode reenviar sem saber se a primeira chegou.
// O formato "uuid" do Elysia também aceita "urn:uuid:...", que o Postgres recusa.
const UUID = "^[0-9a-fA-F]{8}(-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}$";
export const cabecalhoDeEnvio = t.Object({ "idempotency-key": t.Optional(t.String({ pattern: UUID })) });
