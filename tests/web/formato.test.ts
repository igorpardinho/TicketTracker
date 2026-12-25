import { expect, test } from "bun:test";
import { dataHora, hora, numero } from "../../web/src/lib/formato";

test("o número tem ao menos quatro dígitos", () => {
  expect([1, 48, 12345].map(numero)).toEqual(["0001", "0048", "12345"]);
});

test("a data sai no horário de quem lê", () => {
  const iso = "2026-12-23T01:14:00.000Z";
  expect(dataHora(iso, "America/Sao_Paulo")).toBe("22/12/2026, 22:14");
  expect(dataHora(iso, "UTC")).toBe("23/12/2026, 01:14");
  expect(hora(new Date(iso), "America/Sao_Paulo")).toBe("22:14");
});
