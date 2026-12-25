import { isIPv6 } from "node:net";

type Requisicao = { request: Request; server: { requestIP(request: Request): { address: string } | null } | null };

// Quem tem um endereço IPv6 costuma ter a rede /64 inteira, então ela conta como um endereço só.
function redeIPv6(endereco: string) {
  const [inicio = "", fim] = endereco.split("::");
  const grupos = inicio.split(":").filter(Boolean);
  if (fim !== undefined) {
    const finais = fim.split(":").filter(Boolean);
    while (grupos.length + finais.length < 8) grupos.push("0");
    grupos.push(...finais);
  }
  return `${grupos.slice(0, 4).map((grupo) => Number.parseInt(grupo, 16).toString(16)).join(":")}::/64`;
}

// Diz de onde veio a requisição, para o limite de tentativas.
export const origemDaRequisicao = (proxyConfiavel: boolean) => ({ request, server }: Requisicao) => {
  // O proxy acrescenta o endereço real no fim; o que vem antes pode ter sido inventado por quem envia.
  const informado = proxyConfiavel ? request.headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() : undefined;
  const endereco = (informado || server?.requestIP(request)?.address || "desconhecida").replace(/^::ffff:(?=\d+\.)/i, "");
  return isIPv6(endereco) ? redeIPv6(endereco) : endereco;
};

export type OrigemDe = ReturnType<typeof origemDaRequisicao>;
