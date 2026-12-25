<script lang="ts">
  import BotaoCaneta from "../componentes/BotaoCaneta.svelte";
  import Folha from "../componentes/Folha.svelte";
  import { sessao } from "../lib/sessao.svelte";

  let tentando = $state(false);
  let falhou = $state(false);

  async function tentar() {
    if (tentando) return;
    tentando = true;
    falhou = false;
    await sessao.carregar();
    tentando = false;
    falhou = sessao.estado === "sem-conexao";
  }
</script>

<main>
  <Folha>
    <h1 tabindex="-1">Sem conexão</h1>
    <p>O servidor não respondeu. Verifique a internet e tente de novo.</p>
    {#if falhou}<p role="alert">O servidor ainda não respondeu.</p>{/if}
    <BotaoCaneta ocupado={tentando} aoClicar={tentar}>Tentar de novo</BotaoCaneta>
  </Folha>
</main>

<style>
  main {
    max-width: 440px;
    margin: 0 auto;
    padding: clamp(40px, 14vh, 140px) 20px 72px;
  }

  h1 {
    color: var(--impresso);
    font-size: 1.6rem;
  }

  p {
    margin: 10px 0 20px;
  }
</style>
