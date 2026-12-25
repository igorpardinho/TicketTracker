import { DrizzleQueryError } from "drizzle-orm";
import { ValidationError } from "elysia";

const codigoDe = (error: unknown) =>
  error instanceof Error && "code" in error && error.code !== undefined ? ` (${String(error.code)})` : "";

// Descreve um erro para o log sem os valores envolvidos: consultas e validações carregam hash de senha, hash de
// token, e-mail e textos das pessoas.
export function resumirErro(error: unknown) {
  // O texto da consulta tem $1, $2 no lugar dos valores. A mensagem da causa fica de fora, porque pode citá-los.
  if (error instanceof DrizzleQueryError) return `Falha no banco${codigoDe(error.cause)}: ${error.query}`;
  if (error instanceof ValidationError) return `Resposta fora do formato: ${error.all.map((e) => ("path" in e ? e.path : "")).join(", ")}`;
  if (error instanceof Error) return `${error.name}${codigoDe(error)}: ${error.stack ?? error.message}`;
  return "Erro desconhecido";
}
