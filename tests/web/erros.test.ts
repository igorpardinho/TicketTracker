import { expect, test } from "bun:test";
import { mensagemDeErro } from "../../web/src/lib/erros";

const desativada = "Esta conta está desativada. Procure um administrador";
const semResposta = "O servidor não conseguiu responder. Tente de novo";

test.each([
  [401, { erro: "E-mail ou senha inválidos" }, null, "E-mail ou senha inválidos"],
  [403, { erro: desativada }, null, desativada],
  [409, {}, null, semResposta],
  [429, { erro: "x" }, "840", "Muitas tentativas. Tente de novo em 14 minutos"],
  [429, { erro: "x" }, "30", "Muitas tentativas. Tente de novo em 1 minuto"],
  [429, { erro: "x" }, null, "Muitas tentativas. Tente de novo em alguns minutos"],
  [429, { erro: "x" }, "abc", "Muitas tentativas. Tente de novo em alguns minutos"],
  [422, { erro: "Dados inválidos", campos: ["email"] }, null, "Confira os campos destacados"],
  [500, { erro: "Erro interno" }, null, semResposta],
  [502, "<html>", null, semResposta],
  [0, null, null, "Sem conexão com o servidor. Verifique a internet e tente de novo"],
] as const)("status %p com %p e espera %p", (status, corpo, espera, texto) => {
  expect(mensagemDeErro(status, corpo, espera)).toBe(texto);
});
