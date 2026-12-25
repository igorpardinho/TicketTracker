<script lang="ts">
  import Folha from "../componentes/Folha.svelte";

  let { titulo }: { titulo: string } = $props();
</script>

<div>
  <Folha>
    <h1 tabindex="-1">{titulo}</h1>
    <p>Esta tela chega em uma próxima entrega.</p>
  </Folha>
</div>

<style>
  div {
    max-width: 520px;
    margin: 0 auto;
  }

  h1 {
    color: var(--impresso);
    font-size: 1.6rem;
  }

  p {
    margin: 10px 0 0;
  }
</style>
