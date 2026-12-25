import { expect, test } from "bun:test";
import { avisoDeLimite } from "../../web/src/lib/abertura";

test.each([
  [179, 200, ""],
  [180, 200, "Faltam 20 caracteres"],
  [199, 200, "Falta 1 caractere"],
  [200, 200, "Limite de 200 caracteres atingido"],
  [4499, 5000, ""],
  [4500, 5000, "Faltam 500 caracteres"],
  [5000, 5000, "Limite de 5.000 caracteres atingido"],
])("com %p de %p caracteres, o aviso é %p", (tamanho, maximo, aviso) => {
  expect(avisoDeLimite("a".repeat(tamanho), maximo)).toBe(aviso);
});
