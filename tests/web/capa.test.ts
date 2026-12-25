import { expect, test } from "bun:test";
import { avisoDaCapa, quantoFalta, type SituacaoDaVisita, visitaValendo } from "../../web/src/lib/capa";

const AGORA = new Date("2026-12-25T15:00:00Z");
const daquiA = (minutos: number) => new Date(AGORA.getTime() + minutos * 60_000).toISOString();
const situacao = (mudancas: Partial<SituacaoDaVisita> = {}): SituacaoDaVisita => ({
  expiraEm: null,
  terminou: false,
  vaga: true,
  proximaVaga: null,
  ...mudancas,
});
const aviso = (mudancas: Partial<SituacaoDaVisita>) => avisoDaCapa(situacao(mudancas), AGORA, "America/Sao_Paulo");

test.each([
  [23 * 60 + 40, "23 h"],
  [60, "1 h"],
  [59, "59 min"],
  [1 / 3, "1 min"],
])("faltando %p minutos, diz %p", (minutos, texto) => {
  expect(quantoFalta(daquiA(minutos), AGORA)).toBe(texto);
});

test("a visita vale até a hora marcada, mesmo com a capa aberta há tempo", () => {
  expect(visitaValendo(null, AGORA)).toBe(false);
  expect(visitaValendo(situacao(), AGORA)).toBe(false);
  expect(visitaValendo(situacao({ expiraEm: daquiA(1) }), AGORA)).toBe(true);
  expect(visitaValendo(situacao({ expiraEm: daquiA(-1) }), AGORA)).toBe(false);
});

const TERMINOU = "Sua demonstração terminou. Escolha um perfil para começar outra";

test("sem visita e com vaga, a capa não avisa nada", () => {
  expect(aviso({})).toBeNull();
});

test("com a visita valendo, diz quanto falta, mesmo sem vaga para outra", () => {
  const texto = "Sua demonstração continua. Some em 23 h";
  expect(aviso({ expiraEm: daquiA(23 * 60 + 5) })).toBe(texto);
  expect(aviso({ expiraEm: daquiA(23 * 60 + 5), vaga: false })).toBe(texto);
});

test("diz que a visita terminou, inclusive se venceu com a capa aberta", () => {
  expect(aviso({ terminou: true })).toBe(TERMINOU);
  expect(aviso({ expiraEm: daquiA(-1) })).toBe(TERMINOU);
});

test("sem vaga, diz quando abre a próxima, mesmo para quem teve uma visita", () => {
  const cheia = "A demonstração está cheia. A próxima vaga abre por volta das 14:30";
  const proximaVaga = "2026-12-25T17:30:00Z";
  expect(aviso({ vaga: false, proximaVaga })).toBe(cheia);
  expect(aviso({ vaga: false, proximaVaga, terminou: true })).toBe(cheia);
  expect(aviso({ vaga: false })).toBe("A demonstração está cheia. Tente de novo mais tarde");
});
