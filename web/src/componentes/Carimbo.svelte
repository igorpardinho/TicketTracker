<script lang="ts">
  import { daSituacao, type Situacao } from "../lib/fila";

  // `bate`: a pessoa acabou de carimbar.
  let { situacao, tamanho, bate = false }: {
    situacao: Situacao;
    tamanho: "ficha" | "tira";
    bate?: boolean;
  } = $props();
</script>

{#if tamanho === "ficha"}
  <!-- Falhas da borracha: desloca a borda e tira pontos da tinta. -->
  <svg width="0" height="0" aria-hidden="true">
    <filter id="tinta" x="-10%" y="-20%" width="120%" height="140%">
      <feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="4" result="ruido" />
      <feDisplacementMap in="SourceGraphic" in2="ruido" scale="2.2" result="torto" />
      <feColorMatrix in="ruido" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -7 4.6" result="falhas" />
      <feComposite in="torto" in2="falhas" operator="in" />
    </filter>
  </svg>
{/if}
<span class={[tamanho, situacao, { bate }]}>{daSituacao(situacao).texto}</span>

<style>
  svg {
    position: absolute;
  }

  span {
    display: inline-block;
    border: 2px solid;
    border-radius: 5px;
    padding: 1px 8px 2px;
    color: var(--tinta);
    font-size: 0.85rem;
    font-weight: 700;
    font-stretch: 112%;
    line-height: 1.2;
    text-transform: uppercase;
    white-space: nowrap;
    rotate: -2deg;
  }

  .ficha {
    border-width: 4px;
    border-radius: 7px;
    padding: 3px 13px 4px;
    font-size: 1.4rem;
    font-weight: 800;
    rotate: -4deg;
    filter: url(#tinta);
    mix-blend-mode: multiply;
  }

  .bate {
    animation: bater 0.28s ease-out;
  }

  @keyframes bater {
    from {
      opacity: 0.3;
      scale: 1.12;
    }
    /* A borracha aperta o papel, e a tinta assenta. */
    45% {
      opacity: 1;
      scale: 0.985;
    }
  }

  /* O texto mais longo, para caber em um celular. */
  .ficha.em_andamento {
    font-size: min(1.2rem, 5.2vw);
  }

  .aberto {
    --tinta: var(--carimbo-aberto);
  }

  .em_andamento {
    --tinta: var(--carimbo-em-andamento);
  }

  .resolvido {
    --tinta: var(--carimbo-resolvido);
  }

  .fechado {
    --tinta: var(--carimbo-fechado);
  }
</style>
