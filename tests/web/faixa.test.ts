import { expect, test } from "bun:test";
import { destinoDaTroca, fichaAberta } from "../../web/src/lib/faixa";

test.each([
  ["/ficha/3", 3],
  ["/ficha/0", null],
  ["/fila", null],
  ["/senha", null],
])("em %p, a ficha aberta é %p", (caminho, id) => {
  expect(fichaAberta(caminho)).toBe(id);
});

test("na ficha, fica nela se o novo perfil puder vê-la", () => {
  expect(destinoDaTroca("/ficha/3", "atendente", true)).toBe("/ficha/3");
  expect(destinoDaTroca("/ficha/3", "solicitante", true)).toBe("/ficha/3");
  expect(destinoDaTroca("/ficha/3", "solicitante", false)).toBe("/canhotos");
});

test("fora da ficha, vai para a tela inicial do novo perfil", () => {
  expect(destinoDaTroca("/contas", "atendente", true)).toBe("/fila");
  expect(destinoDaTroca("/senha", "admin", true)).toBe("/fila");
  expect(destinoDaTroca("/fila", "solicitante", true)).toBe("/canhotos");
});
