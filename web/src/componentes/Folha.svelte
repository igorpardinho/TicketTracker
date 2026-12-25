<script lang="ts">
  import type { Snippet } from "svelte";
  import { contornoDaFolha, dobraDaFolha } from "../lib/contorno";

  let { cor = "branca", semente = 11, canto = 16, curva = 0, onda = 0, recorte, children }: {
    cor?: "branca" | "amarela";
    semente?: number;
    // Os quatro são os de `contornoDaFolha`.
    canto?: number;
    curva?: number;
    onda?: number;
    recorte?: number;
    children: Snippet;
  } = $props();

  let largura = $state(0);
  let altura = $state(0);
</script>

<div class={["folha", cor]} bind:offsetWidth={largura} bind:offsetHeight={altura}>
  <!-- SVG, e não canvas: uma conversa longa passaria do tamanho máximo de um canvas. -->
  <svg aria-hidden="true">
    <path class="papel" d={contornoDaFolha({ largura, altura, canto, semente, curva, onda, recorte })} />
    <path class="dobra" d={dobraDaFolha({ largura, altura, canto })} />
  </svg>
  {@render children()}
</div>

<style>
  .folha {
    position: relative;
    isolation: isolate;
    padding: 28px 24px 26px;
  }

  .branca {
    --papel: var(--branca);
  }

  .amarela {
    --papel: var(--amarela);
  }

  /* Um retângulo menor, com a sombra crescida até a borda, para ela aparecer também sob o canto dobrado. */
  .folha::before {
    position: absolute;
    inset: 22px 18px 20px;
    z-index: -1;
    box-shadow: 2px 5px 13px 16px color-mix(in srgb, var(--tinta-da-bancada) 45%, transparent);
    content: "";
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

  .papel {
    fill: var(--papel);
  }

  .dobra {
    fill: var(--dobra);
    stroke: color-mix(in srgb, var(--tinta-da-bancada) 22%, transparent);
    stroke-width: 0.8;
  }

  @media (max-width: 560px) {
    .folha {
      padding-inline: 18px;
    }
  }
</style>
