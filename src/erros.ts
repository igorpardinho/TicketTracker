import { Elysia } from "elysia";
import { resumirErro } from "./log";
import { ErroDeDominio, type TipoDeErro } from "./modules/erros";

const STATUS = {
  nao_autenticado: 401,
  sem_permissao: 403,
  nao_encontrado: 404,
  conflito: 409,
  muitas_tentativas: 429,
} as const satisfies Record<TipoDeErro, number>;

// Converte erros em respostas HTTP sem expor detalhes internos nem valores enviados.
export const tratamentoDeErros = new Elysia({ name: "erros" }).onError({ as: "global" }, ({ code, error, request, set, status }) => {
  if (error instanceof ErroDeDominio) {
    const { codigo, segundosDeEspera } = error.detalhes;
    if (segundosDeEspera !== undefined) set.headers["retry-after"] = String(segundosDeEspera);
    return status(STATUS[error.tipo], { erro: error.message, ...(codigo && { codigo }) });
  }

  if (code === "VALIDATION" && error.type !== "response") {
    const campos = [...new Set(error.all.map((e) => ("path" in e ? String(e.path).slice(1) : "")))].filter(Boolean);
    return status(422, { erro: "Dados inválidos", campos });
  }
  if (code === "PARSE") return status(400, { erro: "Corpo da requisição inválido" });
  if (code === "NOT_FOUND") return status(404, { erro: "Rota não encontrada" });

  console.error(`${request.method} ${new URL(request.url).pathname} ${resumirErro(error)}`);
  return status(500, { erro: "Erro interno" });
});
