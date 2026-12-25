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
