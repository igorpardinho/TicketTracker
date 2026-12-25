import { expect, test } from "bun:test";
import { avisoComChamadoFechado, avisoDoEnvio, FECHOU_ANTES, JA_ENVIADO, NAO_CONFIRMOU, novaChave } from "../../web/src/lib/envio";

const falha = { status: 500, texto: "O servidor falhou", codigo: null };

test("cada chave é um UUID diferente", () => {
  const chaves = Array.from({ length: 50 }, novaChave);
  for (const chave of chaves) expect(chave).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  expect(new Set(chaves).size).toBe(50);
});

test("o aviso diz se pode enviar de novo, se o texto anterior já chegou ou o motivo da API", () => {
  expect(avisoDoEnvio({ ...falha, status: 0 })).toBe(NAO_CONFIRMOU);
  expect(avisoDoEnvio({ ...falha, status: 409, codigo: "chave_reutilizada" })).toBe(JA_ENVIADO);
  expect(avisoDoEnvio(falha)).toBe("O servidor falhou");
});

test("com o chamado fechado, nenhum aviso manda enviar de novo", () => {
  expect(avisoComChamadoFechado(NAO_CONFIRMOU)).toBe(FECHOU_ANTES);
  expect(avisoComChamadoFechado(JA_ENVIADO)).toBe(FECHOU_ANTES);
  expect(avisoComChamadoFechado("Um chamado fechado não recebe comentários")).toBe("Um chamado fechado não recebe comentários");
  expect(avisoComChamadoFechado(null)).toBeNull();
});
