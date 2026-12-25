import { Elysia } from "elysia";
import { DemonstracaoCheiaError, MuitasVisitasError } from "./visitas";

export class SemVisitaError extends Error {}

export class PerfilDesativadoError extends Error {
  constructor(nome: string) {
    super(`A conta de ${nome} foi desativada nesta demonstração. Entre como admin para reativá-la ou recomece`);
  }
}

export class LimiteDaVisitaError extends Error {
  constructor(oQue: string) {
    super(`Esta demonstração chegou ao limite de ${oQue}. Recomece para continuar`);
  }
}

// Os erros que só a demonstração tem; os do sistema continuam em `src/erros.ts`.
export const errosDaDemonstracao = new Elysia({ name: "erros-da-demonstracao" }).onError({ as: "global" }, ({ error, set, status }) => {
  if (error instanceof SemVisitaError) return status(401, { erro: error.message });
  if (error instanceof PerfilDesativadoError || error instanceof LimiteDaVisitaError) return status(403, { erro: error.message });
  if (error instanceof MuitasVisitasError || error instanceof DemonstracaoCheiaError) {
    set.headers["retry-after"] = String(error.segundosDeEspera);
    return status(error instanceof MuitasVisitasError ? 429 : 503, { erro: error.message });
  }
});
