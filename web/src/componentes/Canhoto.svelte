<script lang="ts">
  import { contornoDaFolha } from "../lib/contorno";
  import type { Chamado } from "../lib/fila";
  import { numero } from "../lib/formato";
  import Carimbo from "./Carimbo.svelte";

  // Sem chamado, é o canhoto em branco, ainda preso ao formulário.
  let { chamado }: { chamado: Chamado | null } = $props();

  let largura = $state(0);
  let altura = $state(0);
  // O número do chamado decide o rasgo, para o canhoto ser sempre o mesmo.
  const papel = $derived(contornoDaFolha({ largura, altura, canto: 0, semente: chamado?.id ?? 11 }));
</script>

<span class="canhoto" bind:offsetWidth={largura} bind:offsetHeight={altura}>
  <svg aria-hidden="true">
    <path class="sombra" d={papel} />
    <path d={papel} />
  </svg>
  <span class="cabeca">
    <span class="impresso">Canhoto nº</span>
    <span class="numero">{chamado ? numero(chamado.id) : ""}</span>
  </span>
  <span class="corpo">
    <span class="titulo">{chamado?.titulo}</span>
    {#if chamado}<Carimbo situacao={chamado.status} tamanho="tira" />{/if}
  </span>
</span>

<style>
  .canhoto {
    position: relative;
    isolation: isolate;
    display: grid;
    grid-template-columns: 6.4rem 1fr;
    min-height: 84px;
    padding: 18px 20px 14px;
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
    fill: var(--branca);
  }

  .sombra {
    fill: var(--tinta-da-bancada);
    opacity: 0.28;
    transform: translate(1px, 3px);
  }

  .cabeca {
    display: flex;
    flex-direction: column;
    border-right: 1px solid var(--impresso);
  }

  .impresso {
    color: var(--impresso);
    font-size: 0.8rem;
    font-stretch: 88%;
  }

  .numero {
    color: var(--numerador);
    font-size: 1.55rem;
    font-weight: 600;
    font-stretch: 78%;
    font-variant-numeric: tabular-nums;
    line-height: 1.2;
    letter-spacing: 0.04em;
  }

  .corpo {
    display: flex;
    flex-direction: column;
    gap: 6px;
    align-items: start;
    min-width: 0;
    padding-left: 14px;
  }

  .titulo {
    max-width: 100%;
    color: var(--carbono);
    font-weight: 600;
    line-height: 1.3;
    overflow-wrap: anywhere;
  }
</style>
