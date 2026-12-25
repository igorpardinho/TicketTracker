import { type Cookie, Elysia } from "elysia";
import type { Db } from "../../db";
import { perfil } from "../../db/schema";
import { NaoAutenticadoError, SemPermissaoError } from "./erros";
import { DURACAO_SESSAO_SEGUNDOS, usuarioDaSessao } from "./service";

export type Perfil = (typeof perfil.enumValues)[number];

export const COOKIE_SESSAO = "sessao";
export const TODOS_OS_PERFIS = [...perfil.enumValues];

export function gravarSessao(cookie: Record<string, Cookie<unknown>>, token: string, cookieSeguro: boolean) {
  cookie[COOKIE_SESSAO]!.set({
    value: token,
    httpOnly: true,
    secure: cookieSeguro,
    sameSite: "lax",
    path: "/",
    maxAge: DURACAO_SESSAO_SEGUNDOS,
  });
}

// Uso na rota: `perfis: ["admin"]`. Exige login e um dos perfis, e fornece `usuario` e `tokenDaSessao` ao handler.
export const autenticacao = (db: Db) =>
  new Elysia().macro({
    perfis: (permitidos: Perfil[]) => ({
      async resolve({ cookie }) {
        const token = cookie[COOKIE_SESSAO]?.value;
        if (typeof token !== "string" || !token) throw new NaoAutenticadoError();
        const usuario = await usuarioDaSessao(db, token);
        if (!permitidos.includes(usuario.perfil)) throw new SemPermissaoError();
        return { usuario, tokenDaSessao: token };
      },
    }),
  });
