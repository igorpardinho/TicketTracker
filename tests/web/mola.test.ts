import { expect, test } from "bun:test";
import { curvaDaBorda, embaloAte, Mola, MOLA_DA_FOLHA, terminoDoArraste } from "../../web/src/lib/mola";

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

// Leva a folha de `de` até `destino` e conta por onde ela passou.
function percurso(de: number, destino: 0 | 1, velocidade = 0) {
  const mola = new Mola({ ...MOLA_DA_FOLHA, x: de });
  mola.alvo = destino;
  mola.v = velocidade;
  const posicoes: number[] = [];
  while (mola.avancar(1000 / 60)) {
    posicoes.push(mola.x);
    expect(posicoes.length).toBeLessThan(200);
  }
  return posicoes;
}

test("a folha chega ao lugar sem passar dele, puxada ou guardada", () => {
  expect(Math.max(...percurso(0, 1))).toBeLessThanOrEqual(1.001);
  expect(Math.min(...percurso(1, 0))).toBeGreaterThanOrEqual(-0.001);
});

test("a folha leva de 0,3 s a 0,5 s para fazer 90% do caminho", () => {
  const ms = (percurso(0, 1).findIndex((x) => x >= 0.9) + 1) * (1000 / 60);
  expect(ms).toBeGreaterThan(300);
  expect(ms).toBeLessThan(500);
});

test.each([0.1, 0.5, 0.9, 1])("solta em %p com um puxão forte, a folha também não passa do lugar", (posicao) => {
  expect(Math.max(...percurso(posicao, 1, embaloAte(1, posicao, 0.4)), 0)).toBeLessThanOrEqual(1.005);
  expect(Math.min(...percurso(1 - posicao, 0, embaloAte(0, 1 - posicao, -0.4)), 1)).toBeGreaterThanOrEqual(-0.005);
});

test("um embalo leve, ou contra o destino, continua como a pessoa deu", () => {
  expect(embaloAte(1, 0.4, 0.05)).toBe(0.05);
  expect(embaloAte(1, 0.9, -0.02)).toBe(-0.02);
  expect(embaloAte(0, 0.6, -0.05)).toBe(-0.05);
});

test("a borda se curva contra o movimento, cada vez mais, sem travar no limite", () => {
  expect(curvaDaBorda(0)).toBeCloseTo(0);
  let anterior = 0;
  for (const velocidade of [5, 15, 30, 45, 60]) {
    const curva = curvaDaBorda(velocidade);
    expect(curva).toBeLessThan(anterior - 0.5);
    expect(curva).toBeGreaterThan(-20);
    expect(curvaDaBorda(-velocidade)).toBeCloseTo(-curva);
    anterior = curva;
  }
});
