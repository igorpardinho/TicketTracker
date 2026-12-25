<script lang="ts">
  import { navegacao, seguirLink } from "../lib/navegacao.svelte";
  import { linksDoMenu, type Usuario } from "../lib/rotas";
  import { sessao } from "../lib/sessao.svelte";
  import BotaoCaneta from "./BotaoCaneta.svelte";

  let { usuario }: { usuario: Usuario } = $props();

  let saindo = $state(false);
  let erro = $state<string | null>(null);

  async function sair() {
    if (saindo) return;
    saindo = true;
    erro = null;
    erro = await sessao.sair();
    saindo = false;
    if (!erro) navegacao.ir("/entrar", { trocar: true });
  }
</script>

<header>
  <span class="marca">TicketTracker</span>
  <nav aria-label="Principal">
    {#each linksDoMenu(usuario.perfil) as link (link.caminho)}
      <a href={link.caminho} onclick={seguirLink} aria-current={navegacao.caminho === link.caminho ? "page" : undefined}>
        {link.texto}
      </a>
    {/each}
  </nav>
  <div class="pessoa">
    <span class="nome">{usuario.nome}</span>
    <BotaoCaneta ocupado={saindo} aoClicar={sair}>Sair</BotaoCaneta>
  </div>
  {#if erro}<p role="alert">{erro}</p>{/if}
</header>

<style>
  header {
    /* O azul da caneta não tem contraste suficiente sobre a bancada. */
    --tinta-do-botao: var(--tinta-da-bancada);
    display: flex;
    flex-wrap: wrap;
    gap: 10px 28px;
    align-items: center;
    max-width: 1160px;
    margin: 0 auto;
    padding: 20px;
  }

  .marca {
    font-size: 1.3rem;
    font-weight: 700;
    font-stretch: 80%;
  }

  nav {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 20px;
  }

  a {
    padding: 6px 0;
    color: inherit;
    font-weight: 600;
    text-decoration: none;
    background: linear-gradient(currentColor, currentColor) 0 100% / 0 2px no-repeat;
    transition: background-size 0.25s;
  }

  a:hover,
  a[aria-current] {
    background-size: 100% 2px;
  }

  .pessoa {
    display: flex;
    gap: 16px;
    align-items: center;
    min-width: 0;
    margin-left: auto;
  }

  .nome {
    overflow-wrap: anywhere;
  }

  p {
    flex-basis: 100%;
    margin: 0;
    font-weight: 600;
  }
</style>
