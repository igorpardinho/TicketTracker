import type { chamados, usuarios } from "../../db/schema";

export type Status = typeof chamados.$inferSelect.status;
export type NovoChamado = Pick<typeof chamados.$inferInsert, "titulo" | "descricao">;
// Quem pede: basta para saber quais chamados a pessoa alcança.
export type Usuario = Pick<typeof usuarios.$inferSelect, "id" | "perfil">;

// Para cada status de destino, de quais status se pode chegar nele.
const ORIGENS: Record<Status, Status[]> = {
  aberto: ["resolvido"],
  em_andamento: ["aberto"],
  resolvido: ["em_andamento"],
  fechado: ["resolvido"],
};

export const origensDe = (destino: Status) => ORIGENS[destino];

// Decide se um reenvio repete o que já foi gravado.
export const mesmoChamado = (a: NovoChamado, b: NovoChamado) => a.titulo === b.titulo && a.descricao === b.descricao;
