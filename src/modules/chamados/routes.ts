import { Elysia, t } from "elysia";
import type { Db } from "../../db";
import { autenticacao, TODOS_OS_PERFIS } from "../auth/plugin";
import { cabecalhoDeEnvio, idModel } from "../model";
import { chamadoModel, mudancaDeStatusModel, novoChamadoModel } from "./model";
import { abrirChamado, buscarChamado, listarChamados, mudarStatus } from "./service";

const paraResposta = <T extends { dataCriacao: Date }>(chamado: T) => ({
  ...chamado,
  dataCriacao: chamado.dataCriacao.toISOString(),
});

export const chamadosRoutes = (db: Db) =>
  new Elysia({ prefix: "/chamados" })
    .use(autenticacao(db))
    .post("/", async ({ body, headers, usuario, set }) => {
      const chamado = await abrirChamado(db, usuario, body, headers["idempotency-key"]);
      set.status = 201;
      return paraResposta(chamado);
    }, {
      perfis: ["solicitante"],
      headers: cabecalhoDeEnvio,
      body: novoChamadoModel,
      response: { 201: chamadoModel },
      detail: { summary: "Abre um chamado (solicitante)" },
    })
    .get("/", async ({ usuario }) => (await listarChamados(db, usuario)).map(paraResposta), {
      perfis: TODOS_OS_PERFIS,
      response: { 200: t.Array(chamadoModel) },
      detail: { summary: "Lista os chamados; solicitante vê só os próprios" },
    })
    .get("/:id", async ({ params, usuario }) => paraResposta(await buscarChamado(db, usuario, params.id)), {
      perfis: TODOS_OS_PERFIS,
      params: idModel,
      response: { 200: chamadoModel },
      detail: { summary: "Busca um chamado; solicitante vê só os próprios" },
    })
    .patch("/:id/status", async ({ params, body, usuario }) =>
      paraResposta(await mudarStatus(db, usuario, params.id, body.status)), {
      perfis: ["atendente", "admin"],
      params: idModel,
      body: mudancaDeStatusModel,
      response: { 200: chamadoModel },
      detail: { summary: "Muda o status de um chamado (atendente e admin)" },
    });
