import { treaty } from "@elysiajs/eden";
import type { createDemonstracao } from "../../../src/demonstracao/app";
import { OPCOES } from "./api";

// As rotas que só a demonstração tem. A anotação deixa a instalação normal sair sem esta chamada.
export const apiDaDemonstracao = /* @__PURE__ */ treaty<ReturnType<typeof createDemonstracao>["app"]>(location.origin, OPCOES);
