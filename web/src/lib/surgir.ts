import { comMovimento } from "./movimento";

const SUAVE = "cubic-bezier(.2, .7, .2, 1)";

// O que a pessoa pediu para ver aparece em uma passagem curta, em vez de um corte. Já aceita cliques desde o começo.
export function surgir(elemento: Element | null | undefined) {
  if (!elemento || !comMovimento()) return;
  elemento.animate({ opacity: [0, 1], translate: ["0 6px", "0 0"] }, { duration: 180, easing: SUAVE });
}

// Abre o espaço de um item que acabou de entrar em uma lista, para o que vem depois descer aos poucos.
// `ocupado` é a altura do que saiu do lugar dele.
export function abrirEspaco(item: HTMLElement, ocupado = 0) {
  if (!comMovimento()) return;
  const { height, paddingBlock } = getComputedStyle(item);
  item.animate(
    { height: [`${ocupado}px`, height], paddingBlock: ["0", paddingBlock], overflow: ["clip", "clip"] },
    { duration: 320, easing: SUAVE },
  );
}
