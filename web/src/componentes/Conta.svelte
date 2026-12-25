<script lang="ts">
  import { PERFIS } from "../lib/contas";
  import { seguirLink } from "../lib/navegacao.svelte";
  import type { Usuario } from "../lib/rotas";

  // `propria`: a de quem está logado, que não se altera por aqui.
  let { conta, propria }: { conta: Usuario; propria: boolean } = $props();
</script>

<li>
  <div class="dados">
    <span class="nome">{conta.nome}</span>
    {#if propria}<span class="voce">Você</span>{/if}
    <span class="email">{conta.email}</span>
    <span class="perfil">{PERFIS.find((p) => p.valor === conta.perfil)?.texto}</span>
    <span class={{ desativada: !conta.ativo }}>{conta.ativo ? "Ativa" : "Desativada"}</span>
  </div>
  {#if propria}<a href="/senha" onclick={seguirLink}>Trocar minha senha</a>{/if}
</li>

<style>
  li {
    padding: 14px 0;
    border-top: 1px solid var(--impresso);
  }

  .dados {
    display: flex;
    flex-wrap: wrap;
    gap: 0 14px;
    align-items: baseline;
    color: var(--impresso);
  }

  .dados span {
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .nome {
    color: var(--carbono);
    font-size: 1.1rem;
    font-weight: 600;
  }

  .voce {
    font-weight: 700;
  }

  .email {
    flex-basis: 100%;
    color: var(--carbono);
  }

  .desativada {
    color: var(--numerador);
    font-weight: 700;
  }

  a {
    display: inline-block;
    margin-top: 6px;
    color: var(--carbono);
    font-weight: 600;
  }
</style>
