import { afterAll, beforeAll, beforeEach, expect, test } from "bun:test";
import { chamados, comentarios } from "../../src/db/schema";
import { criarCliente } from "../helpers/api";
import { abrirBancoDeTeste } from "../helpers/banco";

type Comentario = { id: number; texto: string; interno: boolean; dataCriacao: string };

let banco: Awaited<ReturnType<typeof abrirBancoDeTeste>>;
let api: ReturnType<typeof criarCliente>;
let ana: string;
let chamadoId: number;

beforeAll(async () => {
  banco = await abrirBancoDeTeste("comentarios");
  api = criarCliente(banco.db);
});
afterAll(() => banco?.fechar());
beforeEach(async () => {
  await banco.limpar();
  ana = await api.entrarComo("solicitante", "ana");
  const res = await api.pedir("POST", "/chamados", { titulo: "Impressora", descricao: "Não liga" }, ana);
  chamadoId = ((await res.json()) as { id: number }).id;
});

const comentar = (cookie: string | undefined, dados: object, id = chamadoId) =>
  api.pedir("POST", `/chamados/${id}/comentarios`, dados, cookie);
const listar = (cookie?: string, id = chamadoId) =>
  api.pedir("GET", `/chamados/${id}/comentarios`, undefined, cookie);
const textos = async (cookie: string) => ((await (await listar(cookie)).json()) as Comentario[]).map((c) => c.texto);

test("solicitante comenta no próprio chamado", async () => {
  const res = await comentar(ana, { texto: "  Já tentei reiniciar  " });
  expect(res.status).toBe(201);
  const comentario = (await res.json()) as Comentario;
  expect(comentario as unknown).toEqual({
    id: expect.any(Number),
    texto: "Já tentei reiniciar",
    interno: false,
    dataCriacao: expect.any(String),
    autor: { id: expect.any(Number), nome: "ana" },
  });
  expect(new Date(comentario.dataCriacao).toISOString()).toBe(comentario.dataCriacao);
});

test("todos com acesso veem a conversa, do mais antigo ao mais novo", async () => {
  const atendente = await api.entrarComo("atendente");
  const admin = await api.entrarComo("admin");
  await comentar(ana, { texto: "um" });
  await comentar(atendente, { texto: "dois" });
  await comentar(admin, { texto: "três" });
  for (const cookie of [ana, atendente, admin]) {
    expect(await textos(cookie)).toEqual(["um", "dois", "três"]);
  }
});

test.each(["atendente", "admin"] as const)("comentário interno de %s não aparece para o solicitante", async (perfil) => {
  const equipe = await api.entrarComo(perfil);
  const res = await comentar(equipe, { texto: "Peça em falta", interno: true });
  expect(res.status).toBe(201);
  expect(await res.json()).toMatchObject({ interno: true });
  await comentar(equipe, { texto: "Estamos verificando" });

  expect(await textos(equipe)).toEqual(["Peça em falta", "Estamos verificando"]);
  expect(await textos(ana)).toEqual(["Estamos verificando"]);
});

test("solicitante não cria comentário interno", async () => {
  expect((await comentar(ana, { texto: "x", interno: true })).status).toBe(403);
  expect(await banco.db.select().from(comentarios)).toHaveLength(0);
});

test("solicitante não alcança comentários de chamado alheio", async () => {
  const bia = await api.entrarComo("solicitante", "bia");
  expect((await comentar(bia, { texto: "x" })).status).toBe(404);
  expect((await listar(bia)).status).toBe(404);
});

test("chamado fechado não recebe comentários, mas mostra os antigos", async () => {
  const atendente = await api.entrarComo("atendente");
  await comentar(ana, { texto: "antes" });
  await banco.db.update(chamados).set({ status: "fechado" });
  expect((await comentar(ana, { texto: "depois" })).status).toBe(409);
  expect((await comentar(atendente, { texto: "depois", interno: true })).status).toBe(409);
  expect(await textos(ana)).toEqual(["antes"]);
});

test("comentário enviado durante o fechamento espera e é recusado", async () => {
  let resposta!: Promise<Response>;
  await banco.db.transaction(async (tx) => {
    await tx.update(chamados).set({ status: "fechado" });
    resposta = Promise.resolve(comentar(ana, { texto: "no meio" }));
    await Bun.sleep(150);
  });
  expect((await resposta).status).toBe(409);
  expect(await banco.db.select().from(comentarios)).toHaveLength(0);
});

const enviar = (cookie: string, chave: string, dados: object = { texto: "oi" }, id = chamadoId) =>
  api.pedir("POST", `/chamados/${id}/comentarios`, dados, cookie, undefined, chave);
const total = () => banco.db.$count(comentarios);
const REUTILIZADA = { erro: "Este envio já foi recebido com outro conteúdo", codigo: "chave_reutilizada" };

test("reenviar com a mesma chave devolve o comentário original", async () => {
  const chave = crypto.randomUUID();
  const [primeiro, segundo] = [await enviar(ana, chave), await enviar(ana, chave, { texto: " oi " })];
  expect([primeiro.status, segundo.status]).toEqual([201, 201]);
  expect(await segundo.json()).toEqual(await primeiro.json());
  expect(await total()).toBe(1);
});

test("cinco envios simultâneos com a mesma chave gravam um comentário só", async () => {
  const chave = crypto.randomUUID();
  const respostas = await Promise.all(Array.from({ length: 5 }, () => enviar(ana, chave)));
  expect(respostas.map((r) => r.status)).toEqual([201, 201, 201, 201, 201]);
  const ids = await Promise.all(respostas.map(async (r) => ((await r.json()) as Comentario).id));
  expect(new Set(ids).size).toBe(1);
  expect(await total()).toBe(1);
});

test("reenviar depois do fechamento devolve o comentário já gravado", async () => {
  const chave = crypto.randomUUID();
  const { id } = (await (await enviar(ana, chave)).json()) as Comentario;
  await banco.db.update(chamados).set({ status: "fechado" });
  const repetido = await enviar(ana, chave);
  expect(repetido.status).toBe(201);
  expect(await repetido.json()).toMatchObject({ id });
  const novo = await enviar(ana, crypto.randomUUID());
  expect(novo.status).toBe(409);
  expect(await novo.json()).not.toHaveProperty("codigo");
});

test("a mesma chave com outro texto, visibilidade ou chamado responde 409", async () => {
  const atendente = await api.entrarComo("atendente");
  const outro = await api.pedir("POST", "/chamados", { titulo: "Mouse", descricao: "Parou" }, ana);
  const { id: outroId } = (await outro.json()) as { id: number };
  const chave = crypto.randomUUID();
  await enviar(atendente, chave);
  for (const res of [
    await enviar(atendente, chave, { texto: "outro" }),
    await enviar(atendente, chave, { texto: "oi", interno: true }),
    await enviar(atendente, chave, { texto: "oi" }, outroId),
  ]) {
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual(REUTILIZADA);
  }
  expect(await total()).toBe(1);
});

test("a chave de uma pessoa não alcança o comentário de outra", async () => {
  const atendente = await api.entrarComo("atendente");
  const chave = crypto.randomUUID();
  expect(await (await enviar(ana, chave)).json()).toMatchObject({ autor: { nome: "ana" } });
  expect(await (await enviar(atendente, chave)).json()).toMatchObject({ autor: { nome: "atendente" } });
  expect(await total()).toBe(2);
});

test("chamado inexistente responde 404 e sem login responde 401", async () => {
  const atendente = await api.entrarComo("atendente");
  expect((await comentar(atendente, { texto: "x" }, 999_999)).status).toBe(404);
  expect((await listar(atendente, 999_999)).status).toBe(404);
  expect((await comentar(undefined, { texto: "x" })).status).toBe(401);
  expect((await listar()).status).toBe(401);
});

test.each(["  ", "x".repeat(5001), "a\u0000b"])("texto inválido responde 422", async (texto) => {
  const res = await comentar(ana, { texto });
  expect(res.status).toBe(422);
  expect(await res.json()).toEqual({ erro: "Dados inválidos", campos: ["texto"] });
});
