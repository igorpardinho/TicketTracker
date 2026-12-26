import { expect, test } from "bun:test";
import { Presenca } from "../../web/src/lib/presenca";

const MINUTO = 60_000;

function criar() {
  let agora = 1_000_000;
  const presenca = new Presenca(() => agora);
  return { presenca, passar: (ms: number) => (agora += ms) };
}

test("conta como ausente depois de 5 minutos sem ação", () => {
  const { presenca, passar } = criar();
  passar(5 * MINUTO - 1);
  expect(presenca.ausente()).toBe(false);
  passar(1);
  expect(presenca.ausente()).toBe(true);
});

test("agir recomeça a contagem", () => {
  const { presenca, passar } = criar();
  passar(4 * MINUTO);
  presenca.agir();
  passar(4 * MINUTO);
  expect(presenca.ausente()).toBe(false);
  passar(MINUTO);
  presenca.agir();
  expect(presenca.ausente()).toBe(false);
});

test("avisa só na ação que encerra uma ausência, até parar", () => {
  const { presenca, passar } = criar();
  let avisos = 0;
  const parar = presenca.aoVoltar(() => (avisos += 1));
  presenca.agir();
  expect(avisos).toBe(0);
  passar(5 * MINUTO);
  presenca.agir();
  presenca.agir();
  expect(avisos).toBe(1);
  parar();
  passar(5 * MINUTO);
  presenca.agir();
  expect(avisos).toBe(1);
});
