<script lang="ts">
  import Folha from "../componentes/Folha.svelte";
  import FormularioDeEntrada from "../componentes/FormularioDeEntrada.svelte";
</script>

<main>
  <Folha>
    <h1 tabindex="-1">Entrar</h1>
    <FormularioDeEntrada />
    <p class="ajuda">Não tem conta? Peça a um administrador.</p>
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

  .ajuda {
    margin: 22px 0 0;
    color: var(--impresso);
    font-size: 0.875rem;
  }
</style>
