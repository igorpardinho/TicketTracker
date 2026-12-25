<script lang="ts">
  import { contornoDaBorracha } from "../lib/contorno";
  import type { Situacao } from "../lib/fila";

  let { para, texto, ocupado, longe, aoClicar, elemento = $bindable() }: {
    // A situação que o botão carimba dá a cor da tinta.
    para: Situacao;
    texto: string;
    ocupado: boolean;
    // A cópia do botão está sobre o campo.
    longe: boolean;
    aoClicar: () => void;
    elemento?: HTMLButtonElement;
  } = $props();

  let largura = $state(0);
  let altura = $state(0);
  const borda = $derived(contornoDaBorracha({ largura, altura, semente: 91 }));

  // Clique duplo e tecla segurada valem por um: o segundo cairia na ação seguinte, que pode ser definitiva.
  function clicar(evento: MouseEvent) {
    if (!ocupado && evento.detail <= 1) aoClicar();
  }
</script>

<button
  type="button"
  class={{ longe }}
  style:--tinta="var(--carimbo-{para.replace('_', '-')})"
  aria-disabled={ocupado}
  onclick={clicar}
  onkeydown={(evento) => evento.repeat && evento.key === "Enter" && evento.preventDefault()}
  bind:this={elemento}
  bind:offsetWidth={largura}
  bind:offsetHeight={altura}
>
  <svg aria-hidden="true">
    <path class="base" d={borda} />
    <path class="face" d={borda} />
    <path class="filete" d="M5 5H{Math.max(5, largura - 5)}V{Math.max(5, altura - 5)}H5Z" />
  </svg>
  {texto}
</button>

<style>
  button {
    position: relative;
    isolation: isolate;
    border: 0;
    padding: 11px 20px;
    background: none;
    color: var(--branca);
    font-weight: 700;
    font-stretch: 104%;
    cursor: pointer;
    transition:
      transform 0.22s cubic-bezier(0.3, 1.7, 0.5, 1),
      opacity 0.2s;
  }

  button:hover {
    transform: translateY(-3px) rotate(-1.6deg);
  }

  button:active {
    transform: translateY(4px);
    transition-duration: 0.06s;
  }

  button[aria-disabled="true"] {
    transform: none;
    cursor: progress;
  }

  .longe {
    opacity: 0.25;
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

  .base {
    fill: color-mix(in srgb, var(--tinta) 62%, var(--tinta-da-bancada));
    transform: translateY(5px);
    transition: transform 0.12s;
  }

  button:active .base {
    transform: translateY(1px);
  }

  .face {
    fill: var(--tinta);
  }

  .filete {
    fill: none;
    stroke: var(--branca);
    stroke-opacity: 0.55;
    stroke-width: 1.3;
  }
</style>
