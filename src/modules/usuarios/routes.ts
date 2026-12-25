import { Elysia, t } from "elysia";
import type { Db } from "../../db";
import { autenticacao } from "../auth/plugin";
import { novoUsuarioModel, usuarioModel } from "./model";
import { criarUsuario, listarUsuarios } from "./service";

export const usuariosRoutes = (db: Db) =>
  new Elysia({ prefix: "/usuarios" })
    .use(autenticacao(db))
    .post("/", async ({ body, set }) => {
      const usuario = await criarUsuario(db, body);
      set.status = 201;
      return usuario;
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
    });
