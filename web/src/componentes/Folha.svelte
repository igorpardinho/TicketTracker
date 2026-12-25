<script lang="ts">
  import type { Snippet } from "svelte";
  import { contornoDaFolha, dobraDaFolha } from "../lib/contorno";

  let { cor = "branca", semente = 11, children }: {
    cor?: "branca" | "amarela";
    semente?: number;
    children: Snippet;
  } = $props();

  const CANTO = 16;
  // Sobra em volta da folha, para a sombra e as fibras do rasgo.
  const MARGEM = 40;

  let largura = $state(0);
  let altura = $state(0);
  let tela: HTMLCanvasElement;

  $effect(() => {
    if (!largura) return;
    const escala = Math.min(2, devicePixelRatio || 1);
    tela.width = (largura + MARGEM * 2) * escala;
    tela.height = (altura + MARGEM * 2) * escala;
    tela.style.width = `${largura + MARGEM * 2}px`;
    tela.style.height = `${altura + MARGEM * 2}px`;

    const papel = getComputedStyle(tela).getPropertyValue(`--${cor}`);
    const pincel = tela.getContext("2d")!;
    pincel.setTransform(escala, 0, 0, escala, MARGEM * escala, MARGEM * escala);
    pincel.shadowColor = "rgb(20 40 33 / .42)";
    pincel.shadowBlur = 13 * escala;
    pincel.shadowOffsetX = 2 * escala;
    pincel.shadowOffsetY = 6 * escala;
    pincel.fillStyle = papel;
    pincel.fill(new Path2D(contornoDaFolha({ largura, altura, canto: CANTO, semente })));
    pincel.shadowBlur = 5 * escala;
    pincel.shadowOffsetX = pincel.shadowOffsetY = -escala;
    pincel.fillStyle = "#d3dee2";
    pincel.fill(new Path2D(dobraDaFolha({ largura, altura, canto: CANTO })));
  });
</script>

<div class="folha" bind:offsetWidth={largura} bind:offsetHeight={altura}>
  <canvas bind:this={tela} aria-hidden="true"></canvas>
  {@render children()}
</div>

<style>
  .folha {
    position: relative;
    isolation: isolate;
    padding: 28px 24px 26px;
  }

  canvas {
    position: absolute;
    top: -40px;
    left: -40px;
    z-index: -1;
    pointer-events: none;
  }

  @media (max-width: 560px) {
    .folha {
      padding-inline: 18px;
    }
  }
</style>
