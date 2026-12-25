import { comMovimento } from "./movimento";

const IDA_MS = 330;
const VOLTA_MS = 380;
const SUAVE = "cubic-bezier(.3, .1, .2, 1)";

// Leva uma cópia do botão até o campo, onde ela espera. O botão de verdade não sai do lugar nem perde o foco.
// A cópia fica dentro da `folha`: anda com ela e some com ela.
// Devolve null se não houver o que ver: movimento reduzido ou campo fora da janela.
export function voar(botao: HTMLElement, campo: HTMLElement, folha: HTMLElement) {
  const de = botao.getBoundingClientRect();
  const ate = campo.getBoundingClientRect();
  if (!comMovimento() || ate.bottom < 0 || ate.top > innerHeight) return null;

  const origem = folha.getBoundingClientRect();
  const copia = document.createElement("div");
  copia.dataset.voo = "";
  copia.inert = true;
  copia.ariaHidden = "true";
  Object.assign(copia.style, {
    position: "absolute",
    zIndex: "10",
    left: `${de.x - origem.x}px`,
    top: `${de.y - origem.y}px`,
    width: `${de.width}px`,
    pointerEvents: "none",
  });
  copia.append(botao.cloneNode(true));
  folha.append(copia);

  const x = ate.x + ate.width / 2 - de.x - de.width / 2;
  const y = ate.y + ate.height / 2 - de.y - de.height / 2;
  const noCampo = `translate(${x}px, ${y}px) rotate(-4deg)`;
  const ida = copia.animate(
    [
      { transform: "none" },
      {
        transform: `translate(${x}px, ${y - 46}px) rotate(-7deg) scale(1.08)`,
        offset: 0.72,
        easing: "cubic-bezier(.6, 0, 1, .6)",
      },
      { transform: noCampo },
    ],
    { duration: IDA_MS, easing: SUAVE, fill: "forwards" },
  );

  return {
    chegou: ida.finished,
    voltar() {
      copia
        .animate(
          [
            { transform: noCampo, opacity: 1 },
            { transform: `translate(${x}px, ${y - 30}px) rotate(3deg)`, opacity: 1, offset: 0.3 },
            { transform: "none", opacity: 0 },
          ],
          { duration: VOLTA_MS, easing: SUAVE, fill: "forwards" },
        )
        .finished.finally(() => copia.remove());
    },
  };
}
