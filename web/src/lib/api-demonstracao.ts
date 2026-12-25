import { treaty } from "@elysiajs/eden";
import type { createDemonstracao } from "../../../src/demonstracao/app";
import { OPCOES } from "./api";

// As rotas que só a demonstração tem.
export const apiDaDemonstracao = treaty<ReturnType<typeof createDemonstracao>["app"]>(location.origin, OPCOES);
