import { expect, test } from "bun:test";
import { acharRecemAberto, avisoDeLimite } from "../../web/src/lib/abertura";
import type { Chamado } from "../../web/src/lib/fila";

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

const velho: Chamado = {
  id: 8,
  titulo: "Mouse",
  descricao: "Parou",
  status: "aberto",
  dataCriacao: "2026-12-22T12:14:00.000Z",
  usuario: { id: 1, nome: "Ana" },
};
const novo = { ...velho, id: 9 };
const pedido = { titulo: " Mouse ", descricao: "Parou\n" };

test("reconhece o chamado gravado, sem confundir com um igual mais antigo", () => {
  expect(acharRecemAberto([velho], [novo, velho], pedido)).toBe(novo);
  expect(acharRecemAberto([velho], [velho], pedido)).toBeUndefined();
  expect(acharRecemAberto([], [{ ...novo, descricao: "Outra" }], pedido)).toBeUndefined();
});

test("sem saber o que havia antes, não diz que um chamado é novo", () => {
  expect(acharRecemAberto(undefined, [novo], pedido)).toBeUndefined();
});
