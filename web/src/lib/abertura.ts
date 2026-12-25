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
