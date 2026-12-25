import { treaty } from "@elysiajs/eden";
import type { App } from "../../../src/app";
import { mensagemDeErro } from "./erros";

const LIMITE_MS = 15_000;

export const OPCOES = {
  // Sem isto, um texto como "05/12/2026" viraria Date.
  parseDate: false,
  onRequest: () => ({ signal: AbortSignal.timeout(LIMITE_MS) }),
};

export const api = treaty<App>(location.origin, OPCOES);

// `campos`: os que a API recusou, em um 422. `codigo`: distingue recusas de mesmo status.
export type Falha = { status: number; texto: string; campos: string[]; codigo: string | null };

type Resposta<T> = ({ data: T; error: null } | { data: null; error: { value: unknown } }) & { response?: Response };

const semResposta = (): Falha => ({ status: 0, texto: mensagemDeErro(0, null, null), campos: [], codigo: null });

function camposRecusados(corpo: unknown) {
  const campos = corpo && typeof corpo === "object" && "campos" in corpo ? corpo.campos : [];
  return Array.isArray(campos) ? campos.map(String) : [];
}

const codigoDaRecusa = (corpo: unknown) =>
  corpo && typeof corpo === "object" && "codigo" in corpo ? String(corpo.codigo) : null;

// Espera a chamada e devolve os dados ou a falha já em texto de tela. Nunca lança.
export async function pedir<T>(
  chamada: Promise<Resposta<T>>,
): Promise<{ dados: T; falha: null } | { dados: null; falha: Falha }> {
  let resposta: Resposta<T>;
  try {
    resposta = await chamada;
  } catch {
    // A resposta começou, mas veio cortada ou ilegível.
    return { dados: null, falha: semResposta() };
  }
  if (!resposta.error) return { dados: resposta.data, falha: null };
  const { error, response } = resposta;
  // Sem rede, o Eden devolve um 503 próprio, mas sem `response`.
  if (!response) return { dados: null, falha: semResposta() };
  const { status, headers } = response;
  const texto = mensagemDeErro(status, error.value, headers.get("retry-after"));
  return { dados: null, falha: { status, texto, campos: camposRecusados(error.value), codigo: codigoDaRecusa(error.value) } };
}
