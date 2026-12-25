import { t } from "elysia";
import { perfil } from "../db/schema";

// Sem o default, o Elysia preencheria um perfil ausente com o primeiro da lista.
export const entradaModel = t.Object({ perfil: t.UnionEnum(perfil.enumValues, { default: undefined }) });

export const situacaoModel = t.Object({
  // Quando a visita deste navegador termina, ou null se não há uma valendo.
  expiraEm: t.Nullable(t.String()),
  // Havia uma visita, e ela venceu ou foi encerrada.
  terminou: t.Boolean(),
  vaga: t.Boolean(),
  proximaVaga: t.Nullable(t.String()),
});

export const limpezaModel = t.Object({ apagadas: t.Integer() });
