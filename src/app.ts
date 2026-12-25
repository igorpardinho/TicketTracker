import { openapi } from "@elysiajs/openapi";
import { Elysia, t } from "elysia";

export const createApp = () =>
  new Elysia()
    .use(openapi({ documentation: { info: { title: "TicketTracker API", version: "0.1.0" } } }))
    .get("/health", () => ({ status: "ok" as const }), {
      response: t.Object({ status: t.Literal("ok") }),
      detail: { summary: "Indica se a API está no ar" },
    });
