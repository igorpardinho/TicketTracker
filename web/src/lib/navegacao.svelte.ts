class Navegacao {
  caminho = $state(location.pathname);
  #busca = $state(location.search);
  parametros = $derived(new URLSearchParams(this.#busca));
  endereco = $derived(this.caminho + this.#busca);

  constructor() {
    addEventListener("popstate", () => this.#mostrar(location));
  }

  // `trocar` substitui o endereço atual, para o Voltar não cair em um redirecionamento.
  ir(endereco: string, { trocar = false } = {}) {
    if (trocar) history.replaceState(null, "", endereco);
    else history.pushState(null, "", endereco);
    this.#mostrar(new URL(endereco, location.origin));
  }

  #mostrar({ pathname, search }: { pathname: string; search: string }) {
    this.caminho = pathname;
    this.#busca = search;
  }
}

export const navegacao = new Navegacao();

// Para o onclick de links internos. Ctrl, Shift e botão do meio continuam abrindo outra aba.
export function seguirLink(evento: MouseEvent & { currentTarget: HTMLAnchorElement }) {
  if (evento.button !== 0 || evento.ctrlKey || evento.metaKey || evento.shiftKey || evento.altKey) return;
  evento.preventDefault();
  const endereco = evento.currentTarget.pathname + evento.currentTarget.search;
  if (endereco !== navegacao.endereco) navegacao.ir(endereco);
}
