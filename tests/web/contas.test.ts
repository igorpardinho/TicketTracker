import { expect, test } from "bun:test";
import { erroDaSenha } from "../../web/src/lib/contas";

test.each([
  ["", "Escreva a senha"],
  ["1234567", "Use ao menos 8 caracteres"],
  ["12345678", ""],
  // A API aceita só espaços: a senha é de quem a escolhe.
  ["        ", ""],
])("para a senha %p, o erro é %p", (senha, erro) => {
  expect(erroDaSenha(senha)).toBe(erro);
});
