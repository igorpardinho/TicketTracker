<script lang="ts">
  import type { Consulta } from "../lib/consulta.svelte";
  import { hora } from "../lib/formato";
  import BotaoCaneta from "./BotaoCaneta.svelte";

  let { consulta }: { consulta: Consulta<unknown> } = $props();

  let tentando = $state(false);

  async function tentar() {
    tentando = true;
    await consulta.atualizar();
    tentando = false;
    // O botão some junto com o aviso; sem isto, o foco do teclado se perderia.
    if (consulta.dados) document.querySelector("h1")?.focus();
  }
</script>

{#if consulta.dados}
  <p class="atraso" role="status">
    {#if consulta.falha && consulta.atualizadaEm}
      Não foi possível atualizar. Última atualização às {hora(consulta.atualizadaEm)}.
    {/if}
  </p>
{:else if consulta.falha}
  <div>
    <!-- Some durante a tentativa, para uma nova falha ser anunciada de novo. -->
    {#if !tentando}<p role="alert">{consulta.falha.texto}</p>{/if}
    <BotaoCaneta ocupado={tentando} aoClicar={tentar}>Tentar de novo</BotaoCaneta>
  </div>
{:else}
  <p class="buscando">Buscando</p>
{/if}

<style>
  .atraso {
    margin: 0;
    font-weight: 600;
  }

  /* Acompanha a rolagem, para quem está no fim da tela também ver. */
  .atraso:not(:empty) {
    position: sticky;
    top: 0;
    z-index: 2;
    margin-bottom: 16px;
    padding: 8px 10px;
    background: var(--bancada);
    color: var(--tinta-da-bancada);
  }

  div p {
    margin: 16px 0;
    font-weight: 600;
  }

  /* Só aparece se a resposta demorar. */
  .buscando {
    animation: aparecer 0.2s 0.5s both;
  }

  @keyframes aparecer {
    from {
      opacity: 0;
    }
  }
</style>
