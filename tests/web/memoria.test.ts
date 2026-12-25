import { beforeEach, expect, test } from "bun:test";
import { memoria } from "../../web/src/lib/memoria";

beforeEach(() => {
  memoria.pertence(null);
  memoria.pertence(1);
  memoria.guardar("chamados", [1, 2]);
});

test("guarda enquanto a pessoa é a mesma", () => {
  memoria.pertence(1);
  expect(memoria.ler<number[]>("chamados")).toEqual([1, 2]);
  expect(memoria.ler("outra")).toBeUndefined();
});

test("diz de quem são os dados, para um pedido antigo não gravar nos de outra pessoa", () => {
  expect(memoria.dono).toBe(1);
  memoria.pertence(2);
  expect(memoria.dono).toBe(2);
});

test.each([2, null])("apaga tudo quando a pessoa passa a ser %p", (id) => {
  memoria.pertence(id);
  expect(memoria.ler("chamados")).toBeUndefined();
});
