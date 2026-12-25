import { treaty } from "@elysiajs/eden";
import type { App } from "../../../src/app";
import { mensagemDeErro } from "./erros";

const LIMITE_MS = 15_000;

export const api = treaty<App>(location.origin, {
  onRequest: () => ({ signal: AbortSignal.timeout(LIMITE_MS) }),
});

export type Falha = { status: number; texto: string };

type Resposta<T> = { data: T; error: { value: unknown } | null; response?: Response };

// Espera a chamada e devolve os dados ou a falha já em texto de tela.
export async function pedir<T>(
  chamada: Promise<Resposta<T>>,
): Promise<{ dados: T; falha: null } | { dados: null; falha: Falha }> {
  const { data, error, response } = await chamada;
  if (!error) return { dados: data, falha: null };
  // Sem rede, o Eden devolve um 503 próprio, mas sem `response`.
  const status = response?.status ?? 0;
  const espera = response?.headers.get("retry-after") ?? null;
  return { dados: null, falha: { status, texto: mensagemDeErro(status, error.value, espera) } };
}
