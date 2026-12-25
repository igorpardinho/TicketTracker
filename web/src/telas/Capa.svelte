<script lang="ts">
  import BotaoCaneta from "../componentes/BotaoCaneta.svelte";
  import Folha from "../componentes/Folha.svelte";

  const PERFIS = [
    { nome: "Ana, solicitante", faz: "Abre chamados e acompanha" },
    { nome: "Caio, atendente", faz: "Atende a fila" },
    { nome: "Renata, admin", faz: "Cuida das contas" },
  ];
</script>

<main>
  <Folha>
    <h1 tabindex="-1">TicketTracker</h1>
    <p>Chamados como ordens de serviço em papel carbono. Entre e mexa à vontade.</p>
    <ul>
      {#each PERFIS as { nome, faz } (nome)}
        <li><BotaoCaneta>{nome}</BotaoCaneta> {faz}</li>
      {/each}
    </ul>
  </Folha>
</main>

<style>
  main {
    max-width: 560px;
    margin: 0 auto;
    padding: clamp(32px, 10vh, 110px) 20px 72px;
  }

  h1 {
    color: var(--impresso);
  }
</style>
