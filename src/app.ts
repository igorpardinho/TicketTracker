import { openapi } from "@elysiajs/openapi";
import { Elysia, t } from "elysia";
import type { Db } from "./db";
import { tratamentoDeErros } from "./erros";
import { origemDaRequisicao } from "./modules/auth/origem";
import { authRoutes } from "./modules/auth/routes";
import { chamadosRoutes } from "./modules/chamados/routes";
import { comentariosRoutes } from "./modules/comentarios/routes";
import { usuariosRoutes } from "./modules/usuarios/routes";
import { seguranca, TAMANHO_MAXIMO } from "./seguranca";
import { webRoutes } from "./web";

type Opcoes = {
  db: Db;
  cookieSeguro: boolean;
  // Publica /openapi, que carrega um script de fora do projeto.
  documentacao?: boolean;
  // Há um proxy na frente, que informa o endereço real em X-Forwarded-For.
  proxyConfiavel?: boolean;
  // Pasta do front compilado; sem ela, só a API responde.
  web?: string;
};

export const createApp = ({ db, cookieSeguro, documentacao = false, proxyConfiavel = false, web }: Opcoes) =>
  new Elysia({ serve: { maxRequestBodySize: TAMANHO_MAXIMO } })
    .use(seguranca(cookieSeguro))
    .use(tratamentoDeErros)
    .use(openapi({ enabled: documentacao, documentation: { info: { title: "TicketTracker API", version: "0.1.0" } } }))
    .get("/health", () => ({ status: "ok" as const }), {
      response: t.Object({ status: t.Literal("ok") }),
      detail: { summary: "Indica se a API está no ar" },
    })
    .use(authRoutes(db, cookieSeguro, origemDaRequisicao(proxyConfiavel)))
    .use(usuariosRoutes(db))
    .use(chamadosRoutes(db))
    .use(comentariosRoutes(db))
    .use(web ? webRoutes(web) : new Elysia());

// O front usa este tipo para conhecer as rotas.
export type App = ReturnType<typeof createApp>;
