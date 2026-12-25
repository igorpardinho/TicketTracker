import { expect, test } from "bun:test";
import { Mola, terminoDoArraste } from "../../web/src/lib/mola";

const nova = () => {
  const mola = new Mola({ rigidez: 0.075, atrito: 0.74, precisao: 0.001 });
  mola.alvo = 1;
  return mola;
};

function depoisDe(ms: number, quadro: number) {
  const mola = nova();
  for (let t = 0; t < ms; t += quadro) mola.avancar(quadro);
  return mola.x;
}

test("o movimento dura o mesmo em telas de 60, 120 e 144 Hz", () => {
  const a60 = depoisDe(300, 1000 / 60);
  expect(a60).toBeGreaterThan(0.5);
  for (const hz of [120, 144]) expect(Math.abs(depoisDe(300, 1000 / hz) - a60)).toBeLessThan(0.05);
});

test("depois de uma pausa longa, continua de onde estava, sem saltar", () => {
  const mola = nova();
  mola.avancar(10_000);
  const comPausa = mola.x;
  const outra = nova();
  outra.avancar(100);
  expect(comPausa).toBe(outra.x);
  expect(comPausa).toBeLessThan(1);
});

test("para no alvo e avisa", () => {
  const mola = nova();
  let quadros = 0;
  while (mola.avancar(1000 / 60)) expect(++quadros).toBeLessThan(200);
  expect(mola.x).toBe(1);
  expect(mola.v).toBe(0);
});

test("mudar a posição durante o movimento vale na hora", () => {
  const mola = nova();
  mola.avancar(50);
  mola.x = 0.3;
  expect(mola.x).toBe(0.3);
});

test.each([
  [0.6, 0, 1],
  [0.4, 0, 0],
  [0.3, 0.05, 1],
  [0.7, -0.05, 0],
  [1, 0, 1],
  [0, 0, 0],
] as const)("solto em %p com velocidade %p, termina em %p", (posicao, velocidade, fim) => {
  expect(terminoDoArraste(posicao, velocidade)).toBe(fim);
});
