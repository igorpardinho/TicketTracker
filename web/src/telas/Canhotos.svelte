<script lang="ts">
  import Aviso from "../componentes/Aviso.svelte";
  import Canhoto from "../componentes/Canhoto.svelte";
  import { api, pedir } from "../lib/api";
  import { Consulta } from "../lib/consulta.svelte";
  import { numero } from "../lib/formato";
  import { memoria } from "../lib/memoria";
  import { navegacao, seguirLink } from "../lib/navegacao.svelte";

  // A mesma chave da fila: a ficha abre preenchida com o que está aqui.
  const consulta = new Consulta("chamados", () => pedir(api.chamados.get()));
  $effect(() => consulta.iniciar());

  // O chamado que a pessoa acabou de abrir. Só vale para esta chegada.
  const NOVO = "canhotos/novo";
  const novo = memoria.ler<number>(NOVO);
  memoria.apagar(NOVO);
</script>

<div class="pilha">
  <h1 tabindex="-1">Meus chamados</h1>

  {#if novo}<p class="novo">Chamado nº {numero(novo)} aberto.</p>{/if}

  <Aviso {consulta} />

  {#if consulta.dados?.length === 0}
    <p class="vazia">
      Você ainda não abriu nenhum chamado.
      <a href="/abrir" onclick={seguirLink}>Abrir o primeiro chamado</a>
    </p>
  {:else if consulta.dados}
    <ul aria-label="Meus chamados">
      {#each consulta.dados as chamado (chamado.id)}
        <li>
          <a
            href="/ficha/{chamado.id}"
            onclick={seguirLink}
            style:view-transition-name={navegacao.emTransicao === chamado.id ? "ficha" : undefined}
            style:translate="{((chamado.id * 5) % 9) - 4}px"
          >
            <Canhoto {chamado} />
          </a>
        </li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  .pilha {
    max-width: 520px;
    margin: 0 auto;
  }

  h1 {
    margin-bottom: 22px;
    font-size: 2rem;
  }

  .novo {
    margin: -8px 0 18px;
    font-weight: 600;
  }

  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li + li {
    margin-top: 12px;
  }

  li a {
    display: block;
    color: inherit;
    text-decoration: none;
    transition: transform 0.16s cubic-bezier(0.3, 1.5, 0.5, 1);
  }

  li a:hover,
  li a:focus-visible {
    transform: translateY(-4px) rotate(-0.4deg);
  }

  .vazia {
    margin: 26px 0 0;
    font-size: 1.1rem;
  }

  .vazia a {
    color: inherit;
    font-weight: 600;
  }
</style>
