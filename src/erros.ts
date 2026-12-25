import { Elysia } from "elysia";
import { resumirErro } from "./log";
import {
  ContaDesativadaError,
  ContaPropriaError,
  CredenciaisInvalidasError,
  NaoAutenticadoError,
  SemPermissaoError,
  SenhaAtualIncorretaError,
  TentativasExcedidasError,
} from "./modules/auth/service";
import { ChamadoNaoEncontradoError, TransicaoInvalidaError } from "./modules/chamados/service";
import { ChamadoFechadoError } from "./modules/comentarios/service";
import { ChaveReutilizadaError } from "./modules/idempotencia";
import { EmailEmUsoError, UsuarioNaoEncontradoError } from "./modules/usuarios/service";

// Converte erros em respostas HTTP sem expor detalhes internos nem valores enviados.
export const tratamentoDeErros = new Elysia({ name: "erros" }).onError({ as: "global" }, ({ code, error, request, set, status }) => {
  if (error instanceof CredenciaisInvalidasError || error instanceof NaoAutenticadoError) {
    return status(401, { erro: error.message });
  }
  if (
    error instanceof SemPermissaoError ||
    error instanceof SenhaAtualIncorretaError ||
    error instanceof ContaDesativadaError
  ) {
    return status(403, { erro: error.message });
  }
  if (error instanceof TentativasExcedidasError) {
    set.headers["retry-after"] = String(error.segundosDeEspera);
    return status(429, { erro: error.message });
  }
  if (error instanceof ChamadoNaoEncontradoError || error instanceof UsuarioNaoEncontradoError) {
    return status(404, { erro: error.message });
  }
  if (
    error instanceof EmailEmUsoError ||
    error instanceof TransicaoInvalidaError ||
    error instanceof ContaPropriaError ||
    error instanceof ChamadoFechadoError
  ) {
    return status(409, { erro: error.message });
  }

  // O código permite a quem enviou distinguir este dos outros conflitos.
  if (error instanceof ChaveReutilizadaError) return status(409, { erro: error.message, codigo: "chave_reutilizada" });

  if (code === "VALIDATION" && error.type !== "response") {
    const campos = [...new Set(error.all.map((e) => ("path" in e ? String(e.path).slice(1) : "")))].filter(Boolean);
    return status(422, { erro: "Dados inválidos", campos });
  }
  if (code === "PARSE") return status(400, { erro: "Corpo da requisição inválido" });
  if (code === "NOT_FOUND") return status(404, { erro: "Rota não encontrada" });

  console.error(`${request.method} ${new URL(request.url).pathname} ${resumirErro(error)}`);
  return status(500, { erro: "Erro interno" });
});
