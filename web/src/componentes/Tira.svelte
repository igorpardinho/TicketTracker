<script lang="ts">
  import { contornoDaFolha } from "../lib/contorno";
  import type { Chamado } from "../lib/fila";
  import { dataHora, numero } from "../lib/formato";
  import { navegacao, seguirLink } from "../lib/navegacao.svelte";
  import Carimbo from "./Carimbo.svelte";

  let { chamado, mostrarSituacao }: { chamado: Chamado; mostrarSituacao: boolean } = $props();

  let largura = $state(0);
  let altura = $state(0);
  // O número do chamado decide o rasgo e o desalinho, para a ficha ser sempre a mesma.
  const papel = $derived(contornoDaFolha({ largura, altura, canto: 0, semente: chamado.id }));
</script>

<a
  href="/ficha/{chamado.id}"
  onclick={seguirLink}
  style:view-transition-name={navegacao.emTransicao === chamado.id ? "ficha" : undefined}
  style:translate="{((chamado.id * 5) % 9) - 4}px"
  bind:offsetWidth={largura}
  bind:offsetHeight={altura}
>
  <svg aria-hidden="true">
    <path class="sombra" d={papel} />
    <path d={papel} />
  </svg>
  <span class="numero">{numero(chamado.id)}</span>
  <span class="titulo">{chamado.titulo}</span>
  <span class="dados">
    <span>{chamado.usuario.nome}</span>
    <time datetime={chamado.dataCriacao}>{dataHora(chamado.dataCriacao)}</time>
    {#if mostrarSituacao}<Carimbo situacao={chamado.status} tamanho="tira" />{/if}
  </span>
</a>

<style>
  a {
    position: relative;
    isolation: isolate;
    display: grid;
    grid-template-columns: 5.2rem 1fr;
    gap: 2px 12px;
    align-items: baseline;
    /* A sobra embaixo fica sob a ficha seguinte. */
    padding: 16px 22px 30px;
    color: var(--carbono);
    text-decoration: none;
    transition: transform 0.16s cubic-bezier(0.3, 1.5, 0.5, 1);
  }

  a:hover,
  a:focus-visible {
    transform: translateY(-7px) rotate(-0.25deg);
  }

  /* A ficha sobe sob o mouse; isto a mantém sob ele na borda de baixo. */
  a::after {
    position: absolute;
    inset: 0 0 -10px;
    content: "";
  }

  a:focus-visible {
    outline-offset: -8px;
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
    transform: translate(1px, -2px);
  }

  .numero {
    color: var(--numerador);
    font-size: 1.35rem;
    font-weight: 600;
    font-stretch: 78%;
    font-variant-numeric: tabular-nums;
    letter-spacing: 0.04em;
  }

  .titulo {
    min-width: 0;
    font-size: 1.1rem;
    font-weight: 600;
    line-height: 1.3;
    overflow-wrap: anywhere;
  }

  .dados {
    grid-column: 2;
    display: flex;
    flex-wrap: wrap;
    gap: 4px 18px;
    align-items: center;
    min-width: 0;
    overflow-wrap: anywhere;
  }

  time {
    color: var(--impresso);
    font-stretch: 88%;
  }

  @media (max-width: 560px) {
    a {
      grid-template-columns: 1fr;
      padding-inline: 18px;
    }

    .dados {
      grid-column: 1;
    }
  }
</style>
