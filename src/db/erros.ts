import { DrizzleQueryError } from "drizzle-orm";

// O que se pode dizer de uma consulta que falhou: o código do Postgres e o texto dela, que tem $1, $2 no lugar dos
// valores. A mensagem da causa fica de fora, porque pode citá-los. Devolve undefined se o erro não veio de uma consulta.
export function falhaNoBanco(error: unknown) {
  if (!(error instanceof DrizzleQueryError)) return undefined;
  const { cause } = error;
  const codigo = cause && "code" in cause && cause.code !== undefined ? String(cause.code) : undefined;
  return { codigo, consulta: error.query };
}

export const duplicado = (error: unknown) => falhaNoBanco(error)?.codigo === "23505";
