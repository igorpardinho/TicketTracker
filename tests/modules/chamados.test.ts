import { afterAll, beforeAll, beforeEach, expect, test } from "bun:test";
import { chamados, type statusChamado } from "../../src/db/schema";
import { criarCliente } from "../helpers/api";
import { abrirBancoDeTeste } from "../helpers/banco";

type Status = (typeof statusChamado.enumValues)[number];

const impressora = { titulo: "Impressora", descricao: "Não liga" };

let banco: Awaited<ReturnType<typeof abrirBancoDeTeste>>;
let api: ReturnType<typeof criarCliente>;

beforeAll(async () => {
  banco = await abrirBancoDeTeste("chamados");
  api = criarCliente(banco.db);
});
afterAll(() => banco?.fechar());
beforeEach(() => banco.limpar());

async function abrirChamado(cookie: string, dados: object = impressora) {
  const res = await api.pedir("POST", "/chamados", dados, cookie);
  expect(res.status).toBe(201);
  return (await res.json()) as { id: number; titulo: string; status: Status };
}

const mudarStatus = (id: number, status: string, cookie?: string) =>
  api.pedir("PATCH", `/chamados/${id}/status`, { status }, cookie);

test("solicitante abre um chamado em seu nome", async () => {
  const ana = await api.entrarComo("solicitante", "ana");
  const res = await api.pedir("POST", "/chamados", impressora, ana);
  expect(res.status).toBe(201);
  const chamado: unknown = await res.json();
  expect(chamado).toEqual({
    id: expect.any(Number),
    ...impressora,
    status: "aberto",
    dataCriacao: expect.any(String),
    usuario: { id: expect.any(Number), nome: "ana" },
  });
  const { dataCriacao } = chamado as { dataCriacao: string };
  expect(new Date(dataCriacao).toISOString()).toBe(dataCriacao);
});

test("ignora status e dono enviados na abertura", async () => {
  const ana = await api.entrarComo("solicitante", "ana");
  const chamado = await abrirChamado(ana, { ...impressora, status: "fechado", usuarioId: 999 });
  expect(chamado).toMatchObject({ status: "aberto", usuario: { nome: "ana" } });
});

test.each(["atendente", "admin"] as const)("%s não abre chamados", async (perfil) => {
  const cookie = await api.entrarComo(perfil);
  expect((await api.pedir("POST", "/chamados", impressora, cookie)).status).toBe(403);
});

test("solicitante vê só os próprios chamados", async () => {
  const ana = await api.entrarComo("solicitante", "ana");
  const bia = await api.entrarComo("solicitante", "bia");
  const daAna = await abrirChamado(ana);
  const daBia = await abrirChamado(bia);

  const lista = (await (await api.pedir("GET", "/chamados", undefined, ana)).json()) as { id: number }[];
  expect(lista.map((c) => c.id)).toEqual([daAna.id]);
  expect((await api.pedir("GET", `/chamados/${daAna.id}`, undefined, ana)).status).toBe(200);
  // 404, e não 403, para não revelar que o chamado existe.
  expect((await api.pedir("GET", `/chamados/${daBia.id}`, undefined, ana)).status).toBe(404);
});

test.each(["atendente", "admin"] as const)("%s vê todos os chamados, do mais novo ao mais antigo", async (perfil) => {
  const primeiro = await abrirChamado(await api.entrarComo("solicitante", "ana"));
  const segundo = await abrirChamado(await api.entrarComo("solicitante", "bia"));
  const cookie = await api.entrarComo(perfil);

  const lista = (await (await api.pedir("GET", "/chamados", undefined, cookie)).json()) as { id: number }[];
  expect(lista.map((c) => c.id)).toEqual([segundo.id, primeiro.id]);
  expect((await api.pedir("GET", `/chamados/${primeiro.id}`, undefined, cookie)).status).toBe(200);
});

const permitidas = ["aberto>em_andamento", "em_andamento>resolvido", "resolvido>fechado", "resolvido>aberto"];
const todosOsStatus: Status[] = ["aberto", "em_andamento", "resolvido", "fechado"];

test("só aceita as transições de status combinadas", async () => {
  const { id } = await abrirChamado(await api.entrarComo("solicitante"));
  const atendente = await api.entrarComo("atendente");
  const aceitas: string[] = [];
  for (const de of todosOsStatus) {
    for (const para of todosOsStatus) {
      await banco.db.update(chamados).set({ status: de });
      const res = await mudarStatus(id, para, atendente);
      if (res.status === 200) {
        expect(await res.json()).toMatchObject({ id, status: para });
        aceitas.push(`${de}>${para}`);
      } else {
        expect(res.status).toBe(409);
        expect((await banco.db.select().from(chamados))[0]!.status).toBe(de);
      }
    }
  }
  expect(aceitas.sort()).toEqual([...permitidas].sort());
});

test("admin muda o status, solicitante não", async () => {
  const ana = await api.entrarComo("solicitante");
  const { id } = await abrirChamado(ana);
  expect((await mudarStatus(id, "em_andamento", ana)).status).toBe(403);
  expect((await mudarStatus(id, "em_andamento", await api.entrarComo("admin"))).status).toBe(200);
});

const abrir = (cookie: string, chave?: string, dados: object = impressora) =>
  api.pedir("POST", "/chamados", dados, cookie, undefined, chave);
const total = () => banco.db.$count(chamados);
const novaChave = () => crypto.randomUUID();

test("reenviar com a mesma chave devolve o chamado original", async () => {
  const ana = await api.entrarComo("solicitante", "ana");
  const chave = novaChave();
  const [primeiro, segundo] = [await abrir(ana, chave), await abrir(ana, chave)];
  expect([primeiro.status, segundo.status]).toEqual([201, 201]);
  expect(await segundo.json()).toEqual(await primeiro.json());
  expect(await total()).toBe(1);
});

test("cinco envios simultâneos com a mesma chave abrem um chamado só", async () => {
  const ana = await api.entrarComo("solicitante", "ana");
  const chave = novaChave();
  const respostas = await Promise.all(Array.from({ length: 5 }, () => abrir(ana, chave)));
  expect(respostas.map((r) => r.status)).toEqual([201, 201, 201, 201, 201]);
  const ids = await Promise.all(respostas.map(async (r) => ((await r.json()) as { id: number }).id));
  expect(new Set(ids).size).toBe(1);
  expect(await total()).toBe(1);
});

test.each([{ titulo: "Mouse" }, { descricao: "Outra" }])("a mesma chave com %p diferente responde 409", async (outro) => {
  const ana = await api.entrarComo("solicitante", "ana");
  const chave = novaChave();
  await abrir(ana, chave);
  const res = await abrir(ana, chave, { ...impressora, ...outro });
  expect(res.status).toBe(409);
  expect(await res.json()).toEqual({ erro: "Este envio já foi recebido com outro conteúdo", codigo: "chave_reutilizada" });
  expect(await total()).toBe(1);
});

test("espaços nas pontas não contam como outro conteúdo", async () => {
  const ana = await api.entrarComo("solicitante", "ana");
  const chave = novaChave();
  const [primeiro, segundo] = [await abrir(ana, chave), await abrir(ana, chave, { ...impressora, titulo: "  Impressora  " })];
  expect(segundo.status).toBe(201);
  expect(await segundo.json()).toEqual(await primeiro.json());
});

test("a chave de uma pessoa não alcança o chamado de outra", async () => {
  const chave = novaChave();
  const daAna = await abrir(await api.entrarComo("solicitante", "ana"), chave);
  const daBia = await abrir(await api.entrarComo("solicitante", "bia"), chave);
  expect(await daAna.json()).toMatchObject({ usuario: { nome: "ana" } });
  expect(await daBia.json()).toMatchObject({ usuario: { nome: "bia" } });
  expect(await total()).toBe(2);
});

test("sem chave, dois envios iguais abrem dois chamados", async () => {
  const ana = await api.entrarComo("solicitante", "ana");
  await abrir(ana);
  await abrir(ana);
  expect(await total()).toBe(2);
});

test.each(["abc", "urn:uuid:7d444840-9dc0-41d1-b245-5ffdce74fad2"])("a chave %p, que não é um UUID, responde 422", async (chave) => {
  const res = await abrir(await api.entrarComo("solicitante"), chave);
  expect(res.status).toBe(422);
  expect(await res.json()).toEqual({ erro: "Dados inválidos", campos: ["idempotency-key"] });
});

test("duas mudanças simultâneas iguais: só uma vale", async () => {
  const { id } = await abrirChamado(await api.entrarComo("solicitante"));
  const atendente = await api.entrarComo("atendente");
  const respostas = await Promise.all([1, 2].map(() => mudarStatus(id, "em_andamento", atendente)));
  expect(respostas.map((r) => r.status).sort()).toEqual([200, 409]);
});

test("mudar status altera só o chamado informado", async () => {
  const ana = await api.entrarComo("solicitante");
  const alvo = await abrirChamado(ana);
  const outro = await abrirChamado(ana);
  await mudarStatus(alvo.id, "em_andamento", await api.entrarComo("atendente"));
  expect(await (await api.pedir("GET", `/chamados/${outro.id}`, undefined, ana)).json()).toMatchObject({
    status: "aberto",
  });
});

test("chamado inexistente responde 404", async () => {
  const atendente = await api.entrarComo("atendente");
  expect((await api.pedir("GET", "/chamados/999999", undefined, atendente)).status).toBe(404);
  expect((await mudarStatus(999_999, "em_andamento", atendente)).status).toBe(404);
});

test("sem login, todas as rotas respondem 401", async () => {
  expect((await api.pedir("POST", "/chamados", impressora)).status).toBe(401);
  expect((await api.pedir("GET", "/chamados")).status).toBe(401);
  expect((await api.pedir("GET", "/chamados/1")).status).toBe(401);
  expect((await mudarStatus(1, "resolvido")).status).toBe(401);
});

test.each([
  ["titulo", "  "],
  ["titulo", "x".repeat(201)],
  ["titulo", "a\u0000b"],
  ["descricao", ""],
  ["descricao", "x".repeat(5001)],
  ["descricao", "a\u0000b"],
])("%s inválido responde 422", async (campo, valor) => {
  const ana = await api.entrarComo("solicitante");
  const res = await api.pedir("POST", "/chamados", { ...impressora, [campo]: valor }, ana);
  expect(res.status).toBe(422);
  expect(await res.json()).toEqual({ erro: "Dados inválidos", campos: [campo] });
});

test.each(["abc", "0", "1.5", "2147483648"])("id %p responde 422", async (id) => {
  const ana = await api.entrarComo("solicitante");
  expect((await api.pedir("GET", `/chamados/${id}`, undefined, ana)).status).toBe(422);
});

test("status fora da lista responde 422", async () => {
  expect((await mudarStatus(1, "cancelado", await api.entrarComo("atendente"))).status).toBe(422);
});
