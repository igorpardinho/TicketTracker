import { expect, test } from "bun:test";
import { erroDaSenha, errosDaConta, PERFIS } from "../../web/src/lib/contas";

test.each([
  ["", "Escreva a senha"],
  ["1234567", "Use ao menos 8 caracteres"],
  ["12345678", ""],
  // A API aceita só espaços: a senha é de quem a escolhe.
  ["        ", ""],
])("para a senha %p, o erro é %p", (senha, erro) => {
  expect(erroDaSenha(senha)).toBe(erro);
});

const conta = { nome: "Lia", email: "lia@empresa.com", perfil: "atendente", senha: "12345678" } as const;

test("uma conta completa não tem erros", () => {
  expect(errosDaConta(conta)).toEqual({ nome: "", email: "", senha: "" });
});

test("cada campo da conta diz o que falta", () => {
  expect(errosDaConta({ ...conta, nome: "  ", email: " ", senha: "123" })).toEqual({
    nome: "Escreva o nome",
    email: "Escreva o e-mail",
    senha: "Use ao menos 8 caracteres",
  });
});

test("os perfis aparecem do mais comum ao mais raro", () => {
  expect(PERFIS.map((p) => p.texto)).toEqual(["Solicitante", "Atendente", "Administrador"]);
});
