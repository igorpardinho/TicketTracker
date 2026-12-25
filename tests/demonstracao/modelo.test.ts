import { afterAll, beforeAll, beforeEach, expect, spyOn, test } from "bun:test";
import { eq, sql } from "drizzle-orm";
import postgres from "postgres";
import { TRAVAS } from "../../src/demonstracao/controle";
import { modelos, visitas } from "../../src/demonstracao/schema";
import { abrirDemonstracaoDeTeste } from "../helpers/demonstracao";

let demo: Awaited<ReturnType<typeof abrirDemonstracaoDeTeste>>;

beforeAll(async () => {
  demo = await abrirDemonstracaoDeTeste("modelo");
});
afterAll(() => demo?.fechar());
beforeEach(() => demo.limpar());

const ativos = () => demo.controle.select().from(modelos).where(eq(modelos.ativo, true));

test("monta o modelo com as três contas e um chamado em cada situação", async () => {
  const modelo = await demo.montar();
  expect((await ativos()).map(({ banco }) => banco)).toEqual([modelo]);
  // O modelo não aceita conexões, então quem é conferida é uma cópia.
  const copia = modelo.replace("modelo_v1", "copia");
  await demo.bancos.copiar(modelo, copia);
  const sql = postgres(demo.bancos.urlDe(copia), { max: 1 });
  const contas = await sql<{ perfil: string }[]>`select perfil from usuarios order by perfil`;
  const situacoes = await sql<{ status: string }[]>`select status from chamados order by status`;
  await sql.end();
  expect(contas.map(({ perfil }) => perfil)).toEqual(["solicitante", "atendente", "admin"]);
  expect(situacoes.map(({ status }) => status)).toEqual(["aberto", "em_andamento", "resolvido", "fechado"]);
});

test("o modelo fica fechado para conexões", async () => {
  const sql = postgres(demo.bancos.urlDe(await demo.montar()), { max: 1 });
  expect(await sql`select 1`.then(() => "conectou", (error: { code?: string }) => error.code)).toBe("55000");
  await sql.end();
});

test("montar a mesma versão de novo não refaz nada", async () => {
  await demo.montar();
  const [antes] = await ativos();
  await demo.montar();
  expect(await ativos()).toEqual([antes!]);
});

test("montar outra versão troca o ativo, encerra as visitas antigas e apaga o modelo anterior", async () => {
  const antigo = await demo.montar("v1");
  await demo.controle.insert(visitas).values({
    codigoHash: "x", banco: "y", modelo: antigo, origem: "z", expiraEm: new Date(Date.now() + 60_000), pronta: true,
  });
  const novo = await demo.montar("v2");
  expect((await ativos()).map(({ banco }) => banco)).toEqual([novo]);
  expect(await demo.bancos.listar()).toEqual([novo]);
  const [visita] = await demo.controle.select().from(visitas);
  expect(visita!.encerradaEm).toBeInstanceOf(Date);
});

test("se a montagem falha, o modelo anterior continua ativo", async () => {
  const antigo = await demo.montar("v1");
  const falha = spyOn(demo.bancos, "fechar").mockRejectedValueOnce(new Error("falhou"));
  await expect(demo.montar("v2")).rejects.toThrow("falhou");
  falha.mockRestore();
  expect((await ativos()).map(({ banco }) => banco)).toEqual([antigo]);
  expect(await demo.bancos.listar()).toEqual([antigo]);
});

test("nome de banco fora do padrão é recusado antes de chegar ao Postgres", async () => {
  await expect(demo.bancos.apagar("ticket_tracker")).rejects.toThrow("Nome de banco inválido");
  await expect(demo.montar('v1"; drop')).rejects.toThrow("Nome de banco inválido");
});

test("duas versões montadas ao mesmo tempo terminam bem, e uma só fica", async () => {
  await demo.montar("v0");
  await Promise.all([demo.montar("v1"), demo.montar("v2"), demo.montar("v3")]);
  const nomes = (await ativos()).map(({ banco }) => banco);
  expect(nomes).toHaveLength(1);
  expect(await demo.bancos.listar()).toEqual(nomes);
});

test("ativar um modelo espera quem está reservando uma vaga", async () => {
  await demo.montar("v1");
  let montagem: Promise<string> | undefined;
  let terminou = false;
  await demo.controle.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(${TRAVAS.visitas})`);
    montagem = demo.montar("v2").finally(() => (terminou = true));
    await Bun.sleep(2_000);
    expect(terminou).toBe(false);
  });
  await montagem;
  expect(await demo.bancos.listar()).toEqual([demo.bancos.nome("modelo", "v2")]);
}, 15_000);

test("remontar a mesma versão apaga sobras de outros modelos", async () => {
  const modelo = await demo.montar("v1");
  await demo.bancos.criar(demo.bancos.nome("modelo", "sobra"));
  await demo.montar("v1");
  expect(await demo.bancos.listar()).toEqual([modelo]);
});
