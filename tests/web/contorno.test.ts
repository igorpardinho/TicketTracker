import { expect, test } from "bun:test";
import { contornoDaFolha, riscoDeCaneta, contornoDaBorracha } from "../../web/src/lib/contorno";

const folha = { largura: 520, altura: 700, canto: 16, semente: 11 };
const botao = { largura: 118, altura: 44, semente: 7 };

test("a mesma semente dá o mesmo rasgo, e outra dá um rasgo diferente", () => {
  expect(contornoDaFolha(folha)).toBe(contornoDaFolha(folha));
  expect(contornoDaFolha({ ...folha, semente: 12 })).not.toBe(contornoDaFolha(folha));
});

test.each([0, 1, 280, 520])("o contorno com %p de largura é fechado e só tem números válidos", (largura) => {
  const d = contornoDaFolha({ ...folha, largura });
  expect(d).toStartWith("M");
  expect(d).toEndWith("Z");
  expect(d).not.toMatch(/NaN|Infinity/);
});

test("o picote tem um furo a cada 12 px, em média", () => {
  expect(contornoDaFolha(folha).match(/A3\.1 3\.1/g)).toHaveLength(43);
});

test("o canto inferior direito fica cortado do tamanho da dobra", () => {
  expect(contornoDaFolha(folha)).toContain("L520.0 680.0L504.0 700.0");
});

test("o risco da caneta muda a cada semente", () => {
  expect(riscoDeCaneta(botao)).toBe(riscoDeCaneta(botao));
  expect(riscoDeCaneta({ ...botao, semente: 8 })).not.toBe(riscoDeCaneta(botao));
});

test.each([0, 118])("o risco da caneta com %p de largura só tem números válidos", (largura) => {
  const d = riscoDeCaneta({ ...botao, largura });
  expect(d).toStartWith("M");
  expect(d).not.toMatch(/NaN|Infinity/);
});

test("a borda da borracha é fechada, repetível e sem números inválidos", () => {
  for (const tamanho of [{ largura: 180, altura: 46 }, { largura: 0, altura: 0 }]) {
    const d = contornoDaBorracha({ ...tamanho, semente: 91 });
    expect(d).toMatch(/^M.*Z$/);
    expect(d).not.toMatch(/NaN|Infinity/);
    expect(contornoDaBorracha({ ...tamanho, semente: 91 })).toBe(d);
  }
});
