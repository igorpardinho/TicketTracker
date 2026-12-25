import { expect, test } from "bun:test";
import { mesmoChamado, origensDe } from "../../src/modules/chamados/regras";

test.each([
  ["aberto", ["resolvido"]],
  ["em_andamento", ["aberto"]],
  ["resolvido", ["em_andamento"]],
  ["fechado", ["resolvido"]],
] as const)("só se chega a %p a partir de %p", (destino, origens) => {
  expect(origensDe(destino)).toEqual([...origens]);
});

test("um reenvio é o mesmo chamado só com título e descrição iguais", () => {
  const chamado = { titulo: "Mouse", descricao: "Parou" };
  expect(mesmoChamado(chamado, { ...chamado })).toBe(true);
  expect(mesmoChamado(chamado, { ...chamado, titulo: "Teclado" })).toBe(false);
  expect(mesmoChamado(chamado, { ...chamado, descricao: "Outra" })).toBe(false);
});
