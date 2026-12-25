import { Elysia, t } from "elysia";
import type { Db } from "../../db";
import { autenticacao } from "../auth/plugin";
import { cadastrarUsuario, definirAtivo, redefinirSenha } from "../auth/service";
import { idModel } from "../model";
import { mudancaDeAtivoModel, novoUsuarioModel, redefinicaoDeSenhaModel, usuarioModel } from "./model";
import { listarUsuarios } from "./service";

export const usuariosRoutes = (db: Db) =>
  new Elysia({ prefix: "/usuarios" })
    .use(autenticacao(db))
    .post("/", async ({ body, usuario, set }) => {
      const cadastrado = await cadastrarUsuario(db, usuario.id, body);
      set.status = 201;
      return cadastrado;
    }, {
      perfis: ["admin"],
      body: novoUsuarioModel,
      response: { 201: usuarioModel },
      detail: { summary: "Cadastra um usuário (admin)" },
    })
    .get("/", () => listarUsuarios(db), {
      perfis: ["admin"],
      response: { 200: t.Array(usuarioModel) },
      detail: { summary: "Lista os usuários (admin)" },
    })
    .put("/:id/senha", async ({ params, body, usuario, set }) => {
      await redefinirSenha(db, usuario.id, params.id, body.novaSenha);
      set.status = 204;
    }, {
      perfis: ["admin"],
      params: idModel,
      body: redefinicaoDeSenhaModel,
      detail: { summary: "Redefine a senha de outra pessoa e encerra as sessões dela (admin)" },
    })
    .patch("/:id/ativo", ({ params, body, usuario }) => definirAtivo(db, usuario.id, params.id, body.ativo), {
      perfis: ["admin"],
      params: idModel,
      body: mudancaDeAtivoModel,
      response: { 200: usuarioModel },
      detail: { summary: "Desativa ou reativa outra conta (admin)" },
    });
