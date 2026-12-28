<script lang="ts">
  import type { Comentario } from "../lib/fila";
  import { dataHora } from "../lib/formato";
  import { abrirEspaco } from "../lib/surgir";

  // `novo` é o comentário que a pessoa acabou de escrever aqui.
  let { comentarios, vazia, novo }: { comentarios: Comentario[]; vazia: string; novo?: number } = $props();

  // A altura da frase de conversa vazia, que dá lugar ao primeiro comentário.
  const FRASE = 26;

  // Como ação, e não `@attach`: roda só na entrada do item, e não a cada atualização da conversa.
  function entrar(item: HTMLElement, id: number) {
    if (id === novo) abrirEspaco(item, comentarios.length === 1 ? FRASE : 0);
  }
</script>

{#if comentarios.length > 0}
  <ul>
    {#each comentarios as { id, autor, dataCriacao, texto, interno } (id)}
      <li class={{ interno }} use:entrar={id}>
        <div>
          <b>{autor.nome}{interno ? ", só para a equipe" : ""}</b>
          <time datetime={dataCriacao}>{dataHora(dataCriacao)}</time>
        </div>
        <p class={{ novo: id === novo }}>{texto}</p>
      </li>
    {/each}
  </ul>
{:else}
  <p class="vazia">{vazia}</p>
{/if}

<style>
  ul {
    margin: 14px 0 0;
    padding: 0;
    list-style: none;
  }

  li {
    padding: 9px 0;
    border-bottom: 1px solid color-mix(in srgb, var(--impresso) 35%, transparent);
  }

  div {
    display: flex;
    flex-wrap: wrap;
    gap: 0 14px;
    align-items: baseline;
    justify-content: space-between;
    color: var(--impresso);
    font-size: 0.85rem;
    font-stretch: 90%;
  }

  b {
    font-weight: 600;
    overflow-wrap: anywhere;
  }

  p {
    margin: 0;
    color: var(--carbono);
    overflow-wrap: anywhere;
    white-space: pre-wrap;
  }

  .novo {
    animation: escrever 0.5s cubic-bezier(0.3, 0.6, 0.3, 1);
  }

  @keyframes escrever {
    from {
      clip-path: inset(0 100% 0 0);
    }
    to {
      clip-path: inset(0);
    }
  }

  .interno div {
    color: var(--tinta-da-bancada);
  }

  .interno p {
    font-weight: 600;
  }

  .vazia {
    margin-top: 16px;
    color: inherit;
  }
</style>
