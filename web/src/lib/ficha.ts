import type { Situacao } from "./fila";

export type Acao = { para: Situacao; texto: string; confirmar?: string };

// As mudanças que a equipe pode fazer. Quem decide é a API; isto só escolhe os botões.
const ACOES: Record<Situacao, Acao[]> = {
  aberto: [{ para: "em_andamento", texto: "Começar atendimento" }],
  em_andamento: [{ para: "resolvido", texto: "Marcar como resolvido" }],
  resolvido: [
    { para: "fechado", texto: "Fechar chamado", confirmar: "Confirmar: é definitivo" },
    { para: "aberto", texto: "Reabrir" },
  ],
  fechado: [],
};

export const acoesDaEquipe = (situacao: Situacao) => ACOES[situacao];
