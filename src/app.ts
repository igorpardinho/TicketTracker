import { openapi } from "@elysiajs/openapi";
import { Elysia, t } from "elysia";
import type { Db } from "./db";
import { tratamentoDeErros } from "./erros";
import { authRoutes } from "./modules/auth/routes";
import { chamadosRoutes } from "./modules/chamados/routes";
import { comentariosRoutes } from "./modules/comentarios/routes";
import { usuariosRoutes } from "./modules/usuarios/routes";
import { webRoutes } from "./web";

// `web` é a pasta do front compilado; sem ela, só a API responde.
export const createApp = ({ db, cookieSeguro, web }: { db: Db; cookieSeguro: boolean; web?: string }) =>
  new Elysia()
    .use(tratamentoDeErros)
    .use(openapi({ documentation: { info: { title: "TicketTracker API", version: "0.1.0" } } }))
    .get("/health", () => ({ status: "ok" as const }), {
      response: t.Object({ status: t.Literal("ok") }),
      detail: { summary: "Indica se a API está no ar" },
    })
    .use(authRoutes(db, cookieSeguro))
    .use(usuariosRoutes(db))
    .use(chamadosRoutes(db))
    .use(comentariosRoutes(db))
    .use(web ? webRoutes(web) : new Elysia());

// O front usa este tipo para conhecer as rotas.
export type App = ReturnType<typeof createApp>;
