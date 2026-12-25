import { beforeEach, expect, test } from "bun:test";
import { rascunhos } from "../../web/src/lib/rascunhos";

beforeEach(() => rascunhos.apagarTudo());

test("cada pessoa, chamado e via tem o seu rascunho", () => {
  rascunhos.guardar(1, 48, "branca", "resposta");
  expect(rascunhos.ler(1, 48, "branca")).toBe("resposta");
  expect(rascunhos.ler(1, 48, "amarela")).toBe("");
  expect(rascunhos.ler(1, 47, "branca")).toBe("");
  expect(rascunhos.ler(2, 48, "branca")).toBe("");
  expect(rascunhos.ler(14, 8, "branca")).toBe("");
});

test("apaga um rascunho com texto vazio, ou todos de uma vez", () => {
  rascunhos.guardar(1, 48, "branca", "a");
  rascunhos.guardar(1, 48, "branca", "");
  expect(rascunhos.ler(1, 48, "branca")).toBe("");
  rascunhos.guardar(1, 48, "amarela", "b");
  rascunhos.apagarTudo();
  expect(rascunhos.ler(1, 48, "amarela")).toBe("");
});
