import { Elysia } from "elysia";
import type { Db } from "../../db";
import { usuarioModel } from "../model";
import { loginModel, trocaDeSenhaModel } from "./model";
import type { OrigemDe } from "./origem";
import { autenticacao, COOKIE_SESSAO, gravarSessao, TODOS_OS_PERFIS } from "./plugin";
import { entrar, trocarSenha } from "./senhas";
import { sair } from "./sessoes";

export const authRoutes = (db: Db, cookieSeguro: boolean, origemDe: OrigemDe) =>
  new Elysia({ prefix: "/auth" })
    .use(autenticacao(db))
    .post("/login", async ({ body, cookie, request, server }) => {
      const { token, usuario } = await entrar(db, { ...body, origem: origemDe({ request, server }) });
      gravarSessao(cookie, token, cookieSeguro);
      return usuario;
    }, {
      body: loginModel,
      response: { 200: usuarioModel },
      detail: { summary: "Inicia uma sessão" },
    })
    .post("/logout", async ({ cookie, set }) => {
      const sessao = cookie[COOKIE_SESSAO]!;
      if (typeof sessao.value === "string") await sair(db, sessao.value);
      sessao.set({ value: "", path: "/", maxAge: 0 });
      set.status = 204;
    }, { detail: { summary: "Encerra a sessão" } })
    .post("/senha", async ({ body, usuario, tokenDaSessao, request, server, set }) => {
      const origem = origemDe({ request, server });
      await trocarSenha(db, { ...body, origem, email: usuario.email, token: tokenDaSessao });
      set.status = 204;
    }, {
      perfis: TODOS_OS_PERFIS,
      body: trocaDeSenhaModel,
      detail: { summary: "Troca a própria senha e encerra as outras sessões" },
    })
    .get("/eu", ({ usuario }) => usuario, {
      perfis: TODOS_OS_PERFIS,
      response: { 200: usuarioModel },
      detail: { summary: "Devolve o usuário da sessão" },
    });
