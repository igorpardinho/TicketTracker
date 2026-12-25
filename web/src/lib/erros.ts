const SEM_RESPOSTA = "O servidor não conseguiu responder. Tente de novo";

function esperaEmTexto(retryAfter: string | null) {
  const segundos = Number(retryAfter);
  if (!retryAfter || !Number.isFinite(segundos)) return "alguns minutos";
  const minutos = Math.max(1, Math.ceil(segundos / 60));
  return minutos === 1 ? "1 minuto" : `${minutos} minutos`;
}

// Texto para mostrar quando a API recusa ou não responde. Status 0: sem rede.
export function mensagemDeErro(status: number, corpo: unknown, retryAfter: string | null) {
  if (status === 0) return "Sem conexão com o servidor. Verifique a internet e tente de novo";
  if (status === 422) return "Confira os campos destacados";
  if (status === 429) return `Muitas tentativas. Tente de novo em ${esperaEmTexto(retryAfter)}`;
  if (status < 500 && corpo && typeof corpo === "object" && "erro" in corpo && typeof corpo.erro === "string") {
    return corpo.erro;
  }
  return SEM_RESPOSTA;
}
