class Navegacao {
  caminho = $state(location.pathname);

  constructor() {
    addEventListener("popstate", () => (this.caminho = location.pathname));
  }

  // `trocar` substitui o endereço atual, para o Voltar não cair em um redirecionamento.
  ir(caminho: string, { trocar = false } = {}) {
    if (trocar) history.replaceState(null, "", caminho);
    else history.pushState(null, "", caminho);
    this.caminho = location.pathname;
  }
}

export const navegacao = new Navegacao();

// Para o onclick de links internos. Ctrl, Shift e botão do meio continuam abrindo outra aba.
export function seguirLink(evento: MouseEvent & { currentTarget: HTMLAnchorElement }) {
  if (evento.button !== 0 || evento.ctrlKey || evento.metaKey || evento.shiftKey || evento.altKey) return;
  evento.preventDefault();
  if (evento.currentTarget.pathname !== navegacao.caminho) navegacao.ir(evento.currentTarget.pathname);
}
