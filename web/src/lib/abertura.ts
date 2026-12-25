import type { Chamado } from "./fila";

export type Pedido = { titulo: string; descricao: string };

// Os limites da API.
export const LIMITES = { titulo: 200, descricao: 5_000 };

// Só fala quando faltam 10% ou menos: antes disso, seria ruído.
export function avisoDeLimite(texto: string, maximo: number) {
  const faltam = maximo - texto.length;
  if (faltam > maximo / 10) return "";
  if (faltam <= 0) return `Limite de ${maximo.toLocaleString("pt-BR", { useGrouping: "always" })} caracteres atingido`;
  return faltam === 1 ? "Falta 1 caractere" : `Faltam ${faltam} caracteres`;
}

// O chamado que a API gravou sem a confirmação chegar: tem os mesmos textos e não estava na lista antes.
export function acharRecemAberto(antes: Chamado[] | undefined, depois: Chamado[], pedido: Pedido) {
  if (!antes) return undefined;
  const conhecidos = new Set(antes.map((c) => c.id));
  // A API guarda os textos sem espaços nas pontas.
  const titulo = pedido.titulo.trim();
  const descricao = pedido.descricao.trim();
  return depois.find((c) => !conhecidos.has(c.id) && c.titulo === titulo && c.descricao === descricao);
}
