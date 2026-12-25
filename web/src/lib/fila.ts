import type { Static } from "elysia";
import type { chamadoModel } from "../../../src/modules/chamados/model";
import type { comentarioModel } from "../../../src/modules/comentarios/model";

export type Chamado = Static<typeof chamadoModel>;
export type Comentario = Static<typeof comentarioModel>;
export type Situacao = Chamado["status"];

// Na ordem em que um chamado passa por elas.
export const SITUACOES: { valor: Situacao; texto: string; divisoria: string }[] = [
  { valor: "aberto", texto: "Aberto", divisoria: "Abertos" },
  { valor: "em_andamento", texto: "Em andamento", divisoria: "Em andamento" },
  { valor: "resolvido", texto: "Resolvido", divisoria: "Resolvidos" },
  { valor: "fechado", texto: "Fechado", divisoria: "Fechados" },
];

export const daSituacao = (situacao: Situacao) => SITUACOES.find((s) => s.valor === situacao)!;

// O valor vem da URL, então pode ser qualquer coisa.
export const lerSituacao = (valor: string | null): Situacao =>
  SITUACOES.find((s) => s.valor === valor)?.valor ?? "aberto";

export function enderecoDaFila({ situacao, busca }: { situacao: Situacao; busca: string }) {
  const parametros = new URLSearchParams();
  if (situacao !== "aberto") parametros.set("situacao", situacao);
  if (busca) parametros.set("busca", busca);
  return parametros.size ? `/fila?${parametros}` : "/fila";
}

export function contar(chamados: Chamado[]) {
  const contagem: Record<Situacao, number> = { aberto: 0, em_andamento: 0, resolvido: 0, fechado: 0 };
  for (const { status } of chamados) contagem[status] += 1;
  return contagem;
}

// O til solto, tecla de acento no teclado brasileiro, não está entre os sinais do Unicode.
const simplificar = (texto: string) => texto.normalize("NFD").replace(/[\p{Diacritic}~]/gu, "").toLowerCase();

const palavrasDe = (busca: string) => simplificar(busca).split(/\s+/).filter(Boolean);

export const temBusca = (busca: string) => palavrasDe(busca).length > 0;

// Com busca, olha todas as situações: quem procura nem sempre sabe em qual o chamado está.
export function filtrar(chamados: Chamado[], { situacao, busca }: { situacao: Situacao; busca: string }) {
  const palavras = palavrasDe(busca);
  if (palavras.length === 0) return chamados.filter((c) => c.status === situacao);

  const digitos = /^(?:n[º°]|#)?(\d+)$/.exec(palavras.join(""))?.[1];
  return chamados.filter((c) => {
    if (digitos && c.id === Number(digitos)) return true;
    const texto = simplificar(`${c.titulo} ${c.usuario.nome}`);
    return palavras.every((palavra) => texto.includes(palavra));
  });
}

// O que dizer em uma divisória vazia, e qual outra tem o que ver.
export function filaVazia(
  situacao: Situacao,
  contagem: Record<Situacao, number>,
): { texto: string; ver?: Situacao } {
  const ver = SITUACOES.find((s) => contagem[s.valor] > 0)?.valor;
  if (!ver) return { texto: "Nenhum chamado ainda. Eles aparecem aqui quando alguém abrir o primeiro." };
  return { texto: `Nenhum chamado ${daSituacao(situacao).texto.toLowerCase()}.`, ver };
}

// O que o solicitante lê. A API já não manda os internos para ele; isto é para a via branca da equipe.
export const conversaPublica = (comentarios: Comentario[]) => comentarios.filter((c) => !c.interno);
