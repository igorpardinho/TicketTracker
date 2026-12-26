import type { Static } from "elysia";
import type { situacaoModel } from "../../../src/demonstracao/model";
import { hora } from "./formato";
import type { Perfil } from "./rotas";

export type SituacaoDaVisita = Static<typeof situacaoModel>;

export const PERFIS: { perfil: Perfil; nome: string; email: string; faz: string }[] = [
  { perfil: "solicitante", nome: "Ana", email: "ana@exemplo.com", faz: "Abre e acompanha chamados" },
  { perfil: "atendente", nome: "Caio", email: "caio@exemplo.com", faz: "Atende a fila e carimba a situação" },
  { perfil: "admin", nome: "Renata", email: "renata@exemplo.com", faz: "Atende e cuida das contas" },
];

// Ela pode ter vencido depois que a situação chegou, com a capa aberta.
export const visitaValendo = (situacao: SituacaoDaVisita | null, agora: Date) =>
  !!situacao?.expiraEm && new Date(situacao.expiraEm) > agora;

export function quantoFalta(expiraEm: string, agora: Date) {
  const minutos = Math.floor((new Date(expiraEm).getTime() - agora.getTime()) / 60_000);
  return minutos >= 60 ? `${Math.floor(minutos / 60)} h` : `${Math.max(1, minutos)} min`;
}

// Sem `fuso`, usa o do navegador.
export function avisoDaCapa(situacao: SituacaoDaVisita, agora: Date, fuso?: string) {
  const { expiraEm, terminou, vaga, proximaVaga } = situacao;
  if (expiraEm && visitaValendo(situacao, agora)) return `Sua demonstração continua. Some em ${quantoFalta(expiraEm, agora)}`;
  if (!vaga) {
    const quando = proximaVaga
      ? `A próxima vaga abre por volta das ${hora(new Date(proximaVaga), fuso)}`
      : "Tente de novo mais tarde";
    return `A demonstração está cheia. ${quando}`;
  }
  return terminou || expiraEm ? "Sua demonstração terminou. Escolha um perfil para começar outra" : null;
}
