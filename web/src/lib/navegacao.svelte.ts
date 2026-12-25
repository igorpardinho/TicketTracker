import { tick } from "svelte";

// O que cada entrada do histórico leva com ela.
type Entrada = { chave: string; anterior: string | null };

const lerEntrada = (): Entrada | null => history.state;
const semParametros = (endereco: string) => endereco.split("?")[0];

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
  // Ao voltar, o link que tinha sido seguido naquela tela.
  linkSeguido: string | null = null;

  #entrada: Entrada;
  #voltando = false;
  // Onde cada entrada estava ao sair dela. Some ao recarregar a página.
  #marcas = new Map<string, { rolagem: number; link: string | null }>();

  constructor() {
    // O navegador restauraria a rolagem antes de a tela ser desenhada.
    history.scrollRestoration = "manual";
    this.#entrada = lerEntrada() ?? novaEntrada(null);
    this.anterior = this.#entrada.anterior;
    history.replaceState(this.#entrada, "");
    addEventListener("popstate", () => {
      this.#voltando = false;
      this.#marcar(null);
      this.#entrada = lerEntrada() ?? novaEntrada(null);
      const marca = this.#marcas.get(this.#entrada.chave);
      this.#mostrar(location, marca?.link ?? null);
      this.#rolar(marca?.rolagem ?? 0);
    });
  }

  // `trocar` substitui o endereço atual, para o Voltar não cair em um redirecionamento.
  ir(endereco: string, { trocar = false, link = null }: { trocar?: boolean; link?: string | null } = {}) {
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
    this.#mostrar(destino, null);
    if (outraTela || !trocar) this.#rolar(0);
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

  #mostrar({ pathname, search }: { pathname: string; search: string }, link: string | null) {
    this.caminho = pathname;
    this.#busca = search;
    this.anterior = this.#entrada.anterior;
    this.linkSeguido = link;
  }

  // Espera a tela nova ser desenhada, para ela ter altura.
  #rolar(altura: number) {
    tick().then(() => scrollTo(0, altura));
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
  if (link !== navegacao.endereco) navegacao.ir(link, { link });
}

// Como `seguirLink`, mas retoma a tela como a pessoa a deixou.
export function seguirVolta(evento: CliqueEmLink) {
  if (!assumir(evento)) return;
  navegacao.voltar(evento.currentTarget.pathname);
}
