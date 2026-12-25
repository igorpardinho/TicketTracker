import { afterAll, beforeAll, beforeEach, expect, spyOn, test } from "bun:test";
import { eq } from "drizzle-orm";
import { createDemonstracao } from "../../src/demonstracao/app";
import { visitas as tabela } from "../../src/demonstracao/schema";
import { criarVisitas } from "../../src/demonstracao/visitas";
import { abrirDemonstracaoDeTeste } from "../helpers/demonstracao";

let demo: Awaited<ReturnType<typeof abrirDemonstracaoDeTeste>>;
let visitas: ReturnType<typeof criarVisitas>;

beforeAll(async () => {
  demo = await abrirDemonstracaoDeTeste("limpeza");
  visitas = criarVisitas({ controle: demo.controle, bancos: demo.bancos, segredo: "segredo-de-teste" });
});
afterAll(() => demo?.fechar());
beforeEach(async () => {
  await demo.limpar();
  await demo.montar();
});

const existentes = () => demo.bancos.listar("visita");
const vencer = (banco: string) =>
  demo.controle.update(tabela).set({ expiraEm: new Date(Date.now() - 1_000) }).where(eq(tabela.banco, banco));

test("apaga os bancos vencidos e encerrados, e mantém os que estão valendo", async () => {
  const [vencida, encerrada, ativa] = [await visitas.criar("a"), await visitas.criar("b"), await visitas.criar("c")];
  await vencer(vencida.visita.banco);
  await demo.controle.update(tabela).set({ encerradaEm: new Date() }).where(eq(tabela.banco, encerrada.visita.banco));
  expect(await visitas.limpar()).toEqual({ apagadas: 2 });
  expect(await existentes()).toEqual([ativa.visita.banco]);
  // O registro da encerrada fica até vencer, para contar no limite por hora.
  const registros = (await demo.controle.select().from(tabela)).map(({ banco }) => banco).sort();
  expect(registros).toEqual([ativa.visita.banco, encerrada.visita.banco].sort());
});

test("apaga bancos sem registro, mas não um que está sendo criado", async () => {
  const solto = demo.bancos.nome("visita", "solto");
  await demo.bancos.criar(solto);
  const { visita } = await visitas.criar("a");
  await demo.controle.update(tabela).set({ pronta: false });
  expect(await visitas.limpar()).toEqual({ apagadas: 1 });
  expect(await existentes()).toEqual([visita.banco]);
});

test("reserva abandonada há mais de 5 minutos é desfeita", async () => {
  await visitas.criar("a");
  await demo.controle.update(tabela).set({ pronta: false, criadaEm: new Date(Date.now() - 6 * 60_000) });
  expect(await visitas.limpar()).toEqual({ apagadas: 1 });
  expect((await visitas.situacao()).proximaVaga).toBeNull();
});

test("se um banco não pode ser apagado, segue com os demais e registra o erro", async () => {
  const [uma, outra] = [await visitas.criar("a"), await visitas.criar("b")];
  await vencer(uma.visita.banco);
  await vencer(outra.visita.banco);
  const log = spyOn(console, "error").mockImplementation(() => {});
  const falha = spyOn(demo.bancos, "apagar").mockRejectedValueOnce(new Error("ocupado"));
  expect(await visitas.limpar()).toEqual({ apagadas: 1 });
  expect(log.mock.calls.flat().join()).toContain("ocupado");
  falha.mockRestore();
  log.mockRestore();
  // O registro do que sobrou não se perde, e a próxima limpeza o alcança.
  expect(await demo.controle.select().from(tabela)).toHaveLength(1);
  expect(await visitas.limpar()).toEqual({ apagadas: 1 });
  expect(await demo.controle.select().from(tabela)).toEqual([]);
});

function abrirAplicacao() {
  const tarefas: Promise<unknown>[] = [];
  const aplicacao = createDemonstracao({
    controle: demo.controle,
    bancos: demo.bancos,
    segredo: "segredo-de-teste",
    segredoDaLimpeza: "segredo-da-limpeza",
    cookieSeguro: true,
    depois: (tarefa) => tarefas.push(tarefa),
  });
  return { ...aplicacao, tarefas };
}

test("criar uma visita apaga até 5 vencidas, depois de responder", async () => {
  for (let i = 0; i < 6; i++) await demo.bancos.criar(demo.bancos.nome("visita", `solto${i}`));
  const { app, tarefas, encerrar } = abrirAplicacao();
  const res = await app.handle(
    new Request("http://localhost/demonstracao/entrar", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ perfil: "admin" }),
    }),
  );
  expect(res.status).toBe(200);
  expect(tarefas).toHaveLength(1);
  await Promise.all(tarefas);
  expect(await existentes()).toHaveLength(2);
  await encerrar();
});

test("a rota de limpeza exige o segredo", async () => {
  const { app } = abrirAplicacao();
  await demo.bancos.criar(demo.bancos.nome("visita", "solto"));
  const pedir = (authorization?: string) =>
    app.handle(new Request("http://localhost/demonstracao/limpeza", { headers: authorization ? { authorization } : {} }));
  for (const errado of [undefined, "Bearer outro", "segredo-da-limpeza"]) expect((await pedir(errado)).status).toBe(404);
  expect(await existentes()).toHaveLength(1);
  const res = await pedir("Bearer segredo-da-limpeza");
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ apagadas: 1 });
});
