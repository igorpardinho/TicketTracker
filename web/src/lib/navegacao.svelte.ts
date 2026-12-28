import { tick } from "svelte";
import { trocarTela } from "./transicao";

// O que cada entrada do histórico leva com ela.
type Entrada = { chave: string; anterior: string | null };

const lerEntrada = (): Entrada | null => history.state;
const semParametros = (endereco: string) => endereco.split("?")[0];

const LISTAS = ["/fila", "/canhotos"];

// O número do chamado, se a troca for entre uma lista e a ficha dele, em qualquer sentido.
function chamadoEntre(de: string, para: string) {
  const ficha = LISTAS.includes(de) ? para : LISTAS.includes(para) ? de : "";
  return Number(/^\/ficha\/(\d+)$/.exec(ficha)?.[1]) || null;
}

let entradas = 0;
const novaEntrada = (anterior: string | null): Entrada => ({
  // O horário evita repetir as chaves de antes de recarregar a página.
  chave: `${performance.timeOrigin}-${entradas++}`,
  anterior,
});

class Navegacao {
  caminho = $state(location.pathname);
  #busca = $state(location.search);
  parametros = $derived(new URLSearchParams(this.#busca));
  endereco = $derived(this.caminho + this.#busca);
  // O endereço de onde a pessoa veio nesta aba.
  anterior = $state<string | null>(null);
  // Ao voltar, o link que tinha sido seguido naquela tela. Ao abrir um chamado, o do canhoto dele.
  linkSeguido: string | null = null;
  // O chamado que está indo da lista para a ficha, ou voltando.
  emTransicao = $state<number | null>(null);
  // A troca de agora já tem movimento próprio: o da ficha ou o do gesto de voltar do navegador.
  jaAnimada = false;
  // O endereço já mudou, mas a tela ainda não.
  trocando = false;

  #entrada: Entrada;
  #voltando = false;
  // Muda a cada troca de tela: uma transição que ainda não começou não desfaz a troca seguinte.
  #troca = 0;
  // Onde cada entrada estava ao sair dela. Some ao recarregar a página.
  #marcas = new Map<string, { rolagem: number; link: string | null }>();

  constructor() {
    // O navegador restauraria a rolagem antes de a tela ser desenhada.
    history.scrollRestoration = "manual";
    this.#entrada = lerEntrada() ?? novaEntrada(null);
    this.anterior = this.#entrada.anterior;
    history.replaceState(this.#entrada, "");
    addEventListener("popstate", (evento) => {
      this.#voltando = false;
      this.#marcar(null);
      this.#entrada = lerEntrada() ?? novaEntrada(null);
      const marca = this.#marcas.get(this.#entrada.chave);
      // No gesto de voltar de alguns celulares, o próprio navegador já animou.
      const jaAnimou = "hasUAVisualTransition" in evento && evento.hasUAVisualTransition === true;
      this.#trocar(new URL(location.href), marca?.link ?? null, marca?.rolagem ?? 0, !jaAnimou);
    });
  }

  // `trocar` substitui o endereço atual, para o Voltar não cair em um redirecionamento.
  // `chamado` vai junto na transição e recebe o foco na lista de destino.
  ir(
    endereco: string,
    { trocar = false, link = null, chamado }: { trocar?: boolean; link?: string | null; chamado?: number } = {},
  ) {
    const destino = new URL(endereco, location.origin);
    const outraTela = destino.pathname !== this.caminho;
    if (trocar) {
      try {
        history.replaceState(this.#entrada, "", endereco);
      } catch {
        // O Safari recusa muitas trocas em pouco tempo, como ao digitar na busca. A tela segue sem ela.
      }
    } else {
      this.#marcar(link);
      this.#entrada = novaEntrada(this.endereco);
      history.pushState(this.#entrada, "", endereco);
    }
    this.#trocar(destino, chamado ? `/ficha/${chamado}` : null, outraTela || !trocar ? 0 : null, true, chamado);
  }

  // Volta à tela `padrao` como a pessoa a deixou, se ela veio de lá; senão, abre a tela.
  voltar(padrao: string) {
    if (this.#voltando) return;
    if (this.anterior && semParametros(this.anterior) === padrao) {
      this.#voltando = true;
      history.back();
    } else {
      this.ir(padrao);
    }
  }

  #marcar(link: string | null) {
    const { chave } = this.#entrada;
    // Sair pelo histórico não apaga o link seguido da última vez.
    this.#marcas.set(chave, { rolagem: scrollY, link: link ?? this.#marcas.get(chave)?.link ?? null });
  }

  async #trocar(
    { pathname, search }: URL,
    link: string | null,
    rolagem: number | null,
    animar: boolean,
    levado?: number,
  ) {
    const troca = ++this.#troca;
    const { anterior } = this.#entrada;
    const chamado = animar ? (levado ?? chamadoEntre(this.caminho, pathname)) : null;
    this.emTransicao = chamado;
    this.jaAnimada = !animar || chamado !== null;
    this.trocando = true;
    await trocarTela(async () => {
      if (troca !== this.#troca) return;
      this.trocando = false;
      this.caminho = pathname;
      this.#busca = search;
      this.anterior = anterior;
      this.linkSeguido = link;
      // Espera a tela nova ser desenhada, para ela ter altura.
      await tick();
      if (rolagem !== null) scrollTo(0, rolagem);
    }, chamado !== null);
    if (troca === this.#troca) this.emTransicao = null;
  }
}

export const navegacao = new Navegacao();

type CliqueEmLink = MouseEvent & { currentTarget: HTMLAnchorElement };

// Diz se o clique deve trocar de tela aqui mesmo, e nesse caso impede o navegador de recarregar.
function assumir(evento: CliqueEmLink) {
  if (evento.button !== 0 || evento.ctrlKey || evento.metaKey || evento.shiftKey || evento.altKey) return false;
  evento.preventDefault();
  // O segundo clique de um clique duplo cairia no que apareceu sob o mouse.
  return evento.detail <= 1;
}

// Para o onclick de links internos. Ctrl, Shift e botão do meio continuam abrindo outra aba.
export function seguirLink(evento: CliqueEmLink) {
  if (!assumir(evento)) return;
  const link = evento.currentTarget.pathname + evento.currentTarget.search;
  if (link !== navegacao.endereco && !navegacao.trocando) navegacao.ir(link, { link });
}

// Como `seguirLink`, mas retoma a tela como a pessoa a deixou.
export function seguirVolta(evento: CliqueEmLink) {
  if (!assumir(evento)) return;
  navegacao.voltar(evento.currentTarget.pathname);
}
