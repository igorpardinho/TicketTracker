import { expect, test } from "bun:test";
import { contar, conversaPublica, enderecoDaFila, filaVazia,
  temBusca, filtrar, lerSituacao, type Chamado, type Situacao } from "../../web/src/lib/fila";

const chamado = (id: number, titulo: string, nome: string, status: Situacao): Chamado => ({
  id,
  titulo,
  descricao: "Descrição",
  status,
  dataCriacao: "2026-12-22T12:14:00.000Z",
  usuario: { id: 1, nome },
});

const base = [
  chamado(48, "Impressora do 2º andar", "Marina", "aberto"),
  chamado(47, "Sem acesso ao e-mail", "João", "em_andamento"),
  chamado(12, "Troca de senha", "Marina", "fechado"),
  chamado(2, "Monitor piscando", "Zé", "aberto"),
];

const ids = (busca: string, situacao: Situacao = "aberto") => filtrar(base, { situacao, busca }).map((c) => c.id);

test("sem busca, mostra só a situação escolhida, na ordem da API", () => {
  expect(ids("")).toEqual([48, 2]);
  expect(ids("   ", "fechado")).toEqual([12]);
});

test.each([
  ["impressora", [48]],
  ["IMPRESSORA andar", [48]],
  ["andar impressora", [48]],
  ["joao", [47]],
  ["ze", [2]],
  ["marina", [48, 12]],
  ["marina senha", [12]],
  ["48", [48]],
  ["0048", [48]],
  ["nº 48", [48]],
  ["Nº48", [48]],
  ["#48", [48]],
  ["2", [48, 2]],
  ["4", []],
  ["#", []],
  ["nada disso", []],
] as [string, number[]][])("busca %p em todas as situações", (busca, esperado) => {
  expect(ids(busca)).toEqual(esperado);
});

test("conta cada situação, inclusive as vazias", () => {
  expect(contar(base)).toEqual({ aberto: 2, em_andamento: 1, resolvido: 0, fechado: 1 });
});

test("situação desconhecida na URL vale aberto", () => {
  for (const valor of [null, "", "x", "Fechado"]) expect(lerSituacao(valor)).toBe("aberto");
  expect(lerSituacao("fechado")).toBe("fechado");
});

test.each([
  ["aberto", [0, 2, 1, 0], { texto: "Nenhum chamado aberto.", ver: "em_andamento" }],
  ["resolvido", [3, 0, 0, 9], { texto: "Nenhum chamado resolvido.", ver: "aberto" }],
  ["em_andamento", [0, 0, 0, 9], { texto: "Nenhum chamado em andamento.", ver: "fechado" }],
  ["fechado", [0, 0, 0, 0], { texto: "Nenhum chamado ainda. Eles aparecem aqui quando alguém abrir o primeiro." }],
] as [Situacao, [number, number, number, number], { texto: string; ver?: Situacao }][])(
  "divisória vazia em %s, com as contagens %p",
  (situacao, [aberto, em_andamento, resolvido, fechado], esperado) => {
    expect(filaVazia(situacao, { aberto, em_andamento, resolvido, fechado })).toEqual(esperado);
  },
);

test("o endereço da fila guarda a situação e a busca, sem repetir o padrão", () => {
  expect(enderecoDaFila({ situacao: "aberto", busca: "" })).toBe("/fila");
  expect(enderecoDaFila({ situacao: "fechado", busca: "" })).toBe("/fila?situacao=fechado");
  expect(enderecoDaFila({ situacao: "aberto", busca: "a&b nº" })).toBe("/fila?busca=a%26b+n%C2%BA");
  expect(enderecoDaFila({ situacao: "fechado", busca: "x" })).toBe("/fila?situacao=fechado&busca=x");
});

test("a conversa pública deixa de fora o que é só da equipe, na mesma ordem", () => {
  const comentario = (id: number, interno: boolean) => ({
    id,
    interno,
    texto: "Texto",
    dataCriacao: "2026-12-22T12:14:00.000Z",
    autor: { id: 1, nome: "Caio" },
  });
  const conversa = [comentario(1, false), comentario(2, true), comentario(3, false)];
  expect(conversaPublica(conversa).map((c) => c.id)).toEqual([1, 3]);
});

test("espaços e acentos soltos ainda não são uma busca", () => {
  for (const nada of ["", "  ", "´", "^", "`", "~ "]) expect(temBusca(nada)).toBe(false);
  for (const algo of ["a", "é", "4", "#"]) expect(temBusca(algo)).toBe(true);
});
