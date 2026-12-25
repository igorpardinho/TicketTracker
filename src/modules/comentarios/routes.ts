import { Elysia, t } from "elysia";
import type { Db } from "../../db";
import { autenticacao, TODOS_OS_PERFIS } from "../auth/plugin";
import { cabecalhoDeEnvio, idModel } from "../model";
import { comentarioModel, novoComentarioModel } from "./model";
import { comentar, listarComentarios } from "./service";

const paraResposta = <T extends { dataCriacao: Date }>(comentario: T) => ({
  ...comentario,
  dataCriacao: comentario.dataCriacao.toISOString(),
});

export const comentariosRoutes = (db: Db) =>
  new Elysia({ prefix: "/chamados/:id/comentarios" })
    .use(autenticacao(db))
    .post("/", async ({ params, body, headers, usuario, set }) => {
      const comentario = await comentar(db, usuario, params.id, body, headers["idempotency-key"]);
      set.status = 201;
      return paraResposta(comentario);
    }, {
      perfis: TODOS_OS_PERFIS,
      params: idModel,
      headers: cabecalhoDeEnvio,
      body: novoComentarioModel,
      response: { 201: comentarioModel },
      detail: { summary: "Comenta em um chamado; só atendente e admin criam comentários internos" },
    })
    .get("/", async ({ params, usuario }) => (await listarComentarios(db, usuario, params.id)).map(paraResposta), {
      perfis: TODOS_OS_PERFIS,
      params: idModel,
      response: { 200: t.Array(comentarioModel) },
      detail: { summary: "Lista os comentários; solicitante não vê os internos" },
    });
