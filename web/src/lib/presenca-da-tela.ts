import { Presenca } from "./presenca";

let daTela: Presenca | undefined;

// Criada no primeiro uso: a instalação normal não acompanha nada.
export function presenca() {
  if (daTela) return daTela;
  const nova = new Presenca();
  for (const acao of ["pointerdown", "pointermove", "keydown", "wheel", "visibilitychange"]) {
    document.addEventListener(acao, () => nova.agir(), { capture: true, passive: true });
  }
  return (daTela = nova);
}
