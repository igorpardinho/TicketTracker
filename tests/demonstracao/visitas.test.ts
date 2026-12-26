import { afterAll, beforeAll, beforeEach, expect, spyOn, test } from "bun:test";
import { eq } from "drizzle-orm";
import postgres from "postgres";
import { visitas as tabela } from "../../src/demonstracao/schema";
import { criarVisitas, DemonstracaoCheiaError, LIMITES, MuitasVisitasError } from "../../src/demonstracao/visitas";
import { abrirDemonstracaoDeTeste } from "../helpers/demonstracao";

let demo: Awaited<ReturnType<typeof abrirDemonstracaoDeTeste>>;
const DIA = 24 * 60 * 60 * 1000;

beforeAll(async () => {
  demo = await abrirDemonstracaoDeTeste("visitas");
});
afterAll(() => demo?.fechar());
beforeEach(async () => {
  await demo.limpar();
  await demo.montar("v1", new Date(Date.now() - 30 * DIA));
});

const abrir = (limites: Partial<typeof LIMITES> = {}) =>
  criarVisitas({ controle: demo.controle, bancos: demo.bancos, segredo: "segredo-de-teste", limites: { ...LIMITES, ...limites } });
const bancosDeVisita = async () => (await demo.bancos.listar()).filter((nome) => nome.includes("visita_"));

test("a visita nasce com os dados do modelo e datas recentes", async () => {
  const antes = Date.now();
  const { visita } = await abrir().criar("203.0.113.9");
  expect(visita.expiraEm.getTime() - antes).toBeWithin(DIA - 5_000, DIA + 5_000);
  const sql = postgres(demo.bancos.urlDe(visita.banco), { max: 1 });
  const [chamado] = await sql<{ total: number; ultimo: Date }[]>`select count(*)::int total, max(data_criacao) ultimo from chamados`;
  const [comentario] = await sql<{ ultimo: Date }[]>`select max(data_criacao) ultimo from comentarios`;
  await sql.end();
  expect(chamado!.total).toBe(14);
  for (const { ultimo } of [chamado!, comentario!]) expect(Date.now() - ultimo.getTime()).toBeWithin(0, DIA);
});

test("o controle guarda só o hash do código e uma cifra da origem", async () => {
  const { codigo } = await abrir().criar("203.0.113.9");
  const guardado = JSON.stringify(await demo.controle.select().from(tabela));
  expect(guardado).not.toContain(codigo);
  expect(guardado).not.toContain("203.0.113.9");
  // Sem o segredo, o hash simples de um endereço seria descoberto por tentativa.
  expect(guardado).not.toContain(new Bun.CryptoHasher("sha256").update("203.0.113.9").digest("hex"));
});

test("acha a visita pelo código, e não por um inventado, vazio, vencido ou encerrado", async () => {
  const visitas = abrir();
  const { codigo, visita } = await visitas.criar("a");
  expect(await visitas.achar(codigo)).toEqual(visita);
  for (const outro of [undefined, "", "inventado"]) expect(await visitas.achar(outro)).toBeUndefined();
  await demo.controle.update(tabela).set({ expiraEm: new Date(Date.now() - 1_000) });
  expect(await visitas.achar(codigo)).toBeUndefined();
  await demo.controle.update(tabela).set({ expiraEm: new Date(Date.now() + DIA), encerradaEm: new Date() });
  expect(await visitas.achar(codigo)).toBeUndefined();
});

test("uma versão nova encerra as visitas abertas", async () => {
  const visitas = abrir();
  const { codigo } = await visitas.criar("a");
  await demo.montar("v2");
  expect(await visitas.achar(codigo)).toBeUndefined();
});

test("cliques simultâneos não passam do teto", async () => {
  const visitas = abrir({ visitas: 2 });
  const resultados = await Promise.allSettled(["a", "b", "c", "d", "e", "f"].map((origem) => visitas.criar(origem)));
  const falhas = resultados.filter((r) => r.status === "rejected").map((r) => r.reason);
  expect(falhas).toHaveLength(4);
  for (const falha of falhas) {
    expect(falha).toBeInstanceOf(DemonstracaoCheiaError);
    expect(falha.segundosDeEspera).toBeWithin(DIA / 1000 - 10, DIA / 1000 + 1);
  }
  expect(await bancosDeVisita()).toHaveLength(2);
  const { vaga, proximaVaga } = await visitas.situacao();
  expect(vaga).toBe(false);
  expect(proximaVaga!.getTime() - Date.now()).toBeWithin(DIA - 10_000, DIA + 1_000);
});

test("a mesma origem espera depois do limite por hora; outra entra", async () => {
  const visitas = abrir({ novasPorHora: 2 });
  await visitas.criar("a");
  await visitas.criar("a");
  const falha = await visitas.criar("a").catch((error) => error);
  expect(falha).toBeInstanceOf(MuitasVisitasError);
  expect(falha.segundosDeEspera).toBeWithin(3_590, 3_601);
  await visitas.criar("b");
  await demo.controle.update(tabela).set({ criadaEm: new Date(Date.now() - 61 * 60_000) });
  await visitas.criar("a");
});

test("recomeçar troca o banco, invalida o código antigo e conta no limite", async () => {
  const visitas = abrir({ novasPorHora: 2, visitas: 1 });
  const primeira = await visitas.criar("a");
  const segunda = await visitas.recomecar(primeira.codigo, "a");
  expect(segunda!.visita.banco).not.toBe(primeira.visita.banco);
  expect(await visitas.achar(primeira.codigo)).toBeUndefined();
  expect(await visitas.achar(segunda!.codigo)).toEqual(segunda!.visita);
  await visitas.limpar();
  expect(await bancosDeVisita()).toEqual([segunda!.visita.banco]);
  await expect(visitas.recomecar(segunda!.codigo, "a")).rejects.toBeInstanceOf(MuitasVisitasError);
  // Recusado, a visita atual continua valendo.
  expect(await visitas.achar(segunda!.codigo)).toEqual(segunda!.visita);
  expect(await visitas.recomecar("inventado", "b")).toBeUndefined();
});

test("se a cópia falha, a vaga volta", async () => {
  const visitas = abrir({ visitas: 1, novasPorHora: 1 });
  const falha = spyOn(demo.bancos, "copiar").mockRejectedValueOnce(new Error("falhou"));
  await expect(visitas.criar("a")).rejects.toThrow("falhou");
  falha.mockRestore();
  expect(await demo.controle.select().from(tabela)).toEqual([]);
  await visitas.criar("a");
});

test("enquanto o banco não está pronto, a visita não vale", async () => {
  const visitas = abrir();
  const { codigo, visita } = await visitas.criar("a");
  await demo.controle.update(tabela).set({ pronta: false }).where(eq(tabela.banco, visita.banco));
  expect(await visitas.achar(codigo)).toBeUndefined();
});

test("para de criar quando os bancos passam do tamanho total", async () => {
  const visitas = abrir({ bytes: 1 });
  await expect(visitas.criar("a")).rejects.toBeInstanceOf(DemonstracaoCheiaError);
  expect((await visitas.situacao()).vaga).toBe(false);
});

test("se recomeçar falha, a visita atual continua valendo", async () => {
  const visitas = abrir({ visitas: 1 });
  const { codigo, visita } = await visitas.criar("a");
  const falha = spyOn(demo.bancos, "copiar").mockRejectedValueOnce(new Error("falhou"));
  await expect(visitas.recomecar(codigo, "a")).rejects.toThrow("falhou");
  falha.mockRestore();
  expect(await visitas.achar(codigo)).toEqual(visita);
  expect(await bancosDeVisita()).toEqual([visita.banco]);
});

test("dois recomeços ao mesmo tempo deixam uma visita só", async () => {
  const visitas = abrir();
  const { codigo } = await visitas.criar("a");
  const novas = await Promise.all([visitas.recomecar(codigo, "a"), visitas.recomecar(codigo, "a")]);
  expect(novas.filter(Boolean)).toHaveLength(1);
  await visitas.limpar();
  expect(await bancosDeVisita()).toEqual([novas.find(Boolean)!.visita.banco]);
});

test("recomeçar funciona mesmo no teto de tamanho, porque troca um banco por outro", async () => {
  const { codigo } = await abrir().criar("a");
  expect(await abrir({ bytes: 1 }).recomecar(codigo, "a")).toBeDefined();
});

test("bancos vencidos não deixam a demonstração cheia", async () => {
  await abrir().criar("a");
  await demo.controle.update(tabela).set({ expiraEm: new Date(Date.now() - 1_000) });
  // Cabe o modelo e uma visita, mas não duas.
  const teto = { bytes: (await demo.bancos.tamanhoTotal()) - 1 };
  expect((await abrir(teto).situacao()).vaga).toBe(true);
  expect(await bancosDeVisita()).toEqual([]);

  await abrir().criar("b");
  await demo.controle.update(tabela).set({ expiraEm: new Date(Date.now() - 1_000) });
  await abrir(teto).criar("c");
  expect(await bancosDeVisita()).toHaveLength(1);
});

test("uma reserva abandonada não ocupa vaga", async () => {
  const visitas = abrir({ visitas: 1 });
  await visitas.criar("a");
  await demo.controle.update(tabela).set({ pronta: false, criadaEm: new Date(Date.now() - 6 * 60_000) });
  expect((await visitas.situacao()).vaga).toBe(true);
  await visitas.criar("b");
});

test("muitas consultas à situação medem os bancos uma vez só", async () => {
  const visitas = abrir();
  const medida = spyOn(demo.bancos, "tamanhoTotal");
  await Promise.all(Array.from({ length: 20 }, () => visitas.situacao()));
  await visitas.situacao();
  expect(medida).toHaveBeenCalledTimes(1);
  medida.mockRestore();
});

test("quem passou do limite por hora é recusado sem medir os bancos", async () => {
  await abrir().criar("a");
  const visitas = abrir({ novasPorHora: 1 });
  const medida = spyOn(demo.bancos, "tamanhoTotal");
  await expect(visitas.criar("a")).rejects.toBeInstanceOf(MuitasVisitasError);
  expect(medida).not.toHaveBeenCalled();
  medida.mockRestore();
});

test("se uma versão nova entra no meio da criação, a visita nasce do modelo novo", async () => {
  const visitas = abrir();
  const copiar = demo.bancos.copiar;
  const troca = spyOn(demo.bancos, "copiar").mockImplementationOnce(async (modelo, banco) => {
    await demo.montar("v2");
    return copiar(modelo, banco);
  });
  const { codigo } = await visitas.criar("a");
  troca.mockRestore();
  expect(await visitas.achar(codigo)).toBeDefined();
  expect((await demo.controle.select().from(tabela)).map(({ modelo }) => modelo)).toEqual([demo.bancos.nome("modelo", "v2")]);
});
