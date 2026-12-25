// Diz se quem enviou algo por aqui ainda está aqui. No fim de um envio, o foco só se move nesse caso:
// a pessoa pode já estar digitando em outro lugar.
export function focoContinuaEm(lugar: HTMLElement | undefined) {
  const { activeElement } = document;
  return activeElement === document.body || lugar?.contains(activeElement) === true;
}
