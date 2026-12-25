<script lang="ts">
  import type { Snippet } from "svelte";
  import { riscoDeCaneta } from "../lib/contorno";

  let { tipo = "button", ocupado = false, nome, aoClicar, children }: {
    tipo?: "submit" | "button";
    ocupado?: boolean;
    // Para o leitor de tela, quando o texto sozinho não diz de quem é a ação. Deve começar pelo texto.
    nome?: string;
    aoClicar?: () => void;
    children: Snippet;
  } = $props();

  let botao = $state<HTMLButtonElement>();
  export const focar = () => botao?.focus();

  let largura = $state(0);
  let altura = $state(0);
  // Cada passada do mouse ou foco pelo teclado risca o contorno de novo, um pouco diferente.
  let passada = $state(0);
  const riscar = () => (passada += 1);

  // Tecla segurada vale por uma: a repetição cairia no botão que recebe o foco em seguida.
  // Ocupado, o botão não age, mas também não usa `disabled`, que tiraria dele o foco do teclado.
  function clicar(evento: MouseEvent) {
    if (ocupado) evento.preventDefault();
    else aoClicar?.();
  }
</script>

<button
  type={tipo}
  aria-disabled={ocupado}
  aria-label={nome}
  onclick={clicar}
  onkeydown={(evento) => evento.repeat && evento.key === "Enter" && evento.preventDefault()}
  onpointerenter={(evento) => evento.pointerType === "mouse" && riscar()}
  onfocus={(evento) => evento.currentTarget.matches(":focus-visible") && riscar()}
  bind:this={botao}
  bind:offsetWidth={largura}
  bind:offsetHeight={altura}
>
  {#key passada}
    <svg class={{ riscando: passada > 0 }} aria-hidden="true">
      <path pathLength="1" d={riscoDeCaneta({ largura, altura, semente: 7 + passada * 26 })} />
      <path pathLength="1" d={riscoDeCaneta({ largura, altura, semente: 20 + passada * 26 })} />
    </svg>
  {/key}
  {@render children()}
</button>

<style>
  button {
    position: relative;
    isolation: isolate;
    padding: 9px 18px;
    border: 0;
    background: none;
    color: var(--tinta-do-botao, var(--carbono));
    font-weight: 600;
    cursor: pointer;
    transition: transform 0.12s;
  }

  button:active {
    transform: scale(0.96) rotate(-0.6deg);
  }

  button[aria-disabled="true"] {
    cursor: progress;
  }

  svg {
    position: absolute;
    inset: 0;
    z-index: -1;
    width: 100%;
    height: 100%;
    overflow: visible;
    pointer-events: none;
  }

  path {
    fill: none;
    stroke: currentColor;
    stroke-width: 1.7;
    stroke-linecap: round;
    stroke-dasharray: 1;
  }

  .riscando path {
    animation: riscar 0.42s cubic-bezier(0.45, 0.1, 0.3, 1) both;
  }

  .riscando path + path {
    animation-delay: 0.1s;
  }

  @keyframes riscar {
    from {
      stroke-dashoffset: 1;
    }
    to {
      stroke-dashoffset: 0;
    }
  }
</style>
