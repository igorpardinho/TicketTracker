<script lang="ts">
  import Aviso from "../componentes/Aviso.svelte";
  import Carimbo from "../componentes/Carimbo.svelte";
  import Conversa from "../componentes/Conversa.svelte";
  import Folha from "../componentes/Folha.svelte";
  import { api, pedir } from "../lib/api";
  import { Consulta } from "../lib/consulta.svelte";
  import { conversaPublica } from "../lib/fila";
  import { dataHora, numero } from "../lib/formato";
  import { seguirVolta } from "../lib/navegacao.svelte";
  import { telaInicial, type Usuario } from "../lib/rotas";

  let { id, usuario }: { id: number; usuario: Usuario } = $props();

  async function buscar() {
    const rota = api.chamados({ id });
    const [chamado, comentarios] = await Promise.all([pedir(rota.get()), pedir(rota.comentarios.get())]);
    if (chamado.falha) return chamado;
    if (comentarios.falha) return comentarios;
    return { dados: { chamado: chamado.dados, comentarios: comentarios.dados }, falha: null };
  }

  // A tela é recriada a cada chamado, então o número não muda.
  // svelte-ignore state_referenced_locally
  const consulta = new Consulta(`ficha/${id}`, buscar, { pararSeNaoExiste: true });
  $effect(() => consulta.iniciar());

  const daEquipe = $derived(usuario.perfil !== "solicitante");
  const inexistente = $derived(consulta.falha?.status === 404);
  const dados = $derived(inexistente ? undefined : consulta.dados);
</script>

<div class={["bloco", { duas: daEquipe && !inexistente }]}>
  <p class="volta">
    <a href={telaInicial(usuario.perfil)} onclick={seguirVolta}>
      {daEquipe ? "Voltar para a fila" : "Voltar para meus chamados"}
    </a>
  </p>

  <!-- O solicitante não sabe que existe outra via. -->
  <section aria-label={daEquipe ? "Via do solicitante" : "Ordem de serviço"}>
    <Folha semente={id}>
      <h1 tabindex="-1">Ordem de serviço <span class="numero">nº {numero(id)}</span></h1>
      {#if inexistente}
        <p>Este chamado não existe ou não é seu</p>
      {:else}
        <Aviso {consulta} />
      {/if}
      {#if dados}
        {@render campos(dados.chamado)}
        <Conversa comentarios={conversaPublica(dados.comentarios)} vazia="Nenhuma resposta ainda." />
      {/if}
    </Folha>
  </section>

  {#if daEquipe && dados}
    <section aria-label="Via interna">
      <Folha cor="amarela" semente={id + 1}>
        <h2>Via interna</h2>
        <p>A conversa inteira, com o que só a equipe lê.</p>
        <Conversa comentarios={dados.comentarios} vazia="Nada escrito ainda." />
      </Folha>
    </section>
  {/if}
</div>

{#snippet campos(chamado: NonNullable<typeof dados>["chamado"])}
  <dl>
    <div><dt>Solicitante</dt><dd>{chamado.usuario.nome}</dd></div>
    <div><dt>Aberto em</dt><dd><time datetime={chamado.dataCriacao}>{dataHora(chamado.dataCriacao)}</time></dd></div>
    <div class="linha titulo"><dt>Problema</dt><dd>{chamado.titulo}</dd></div>
    <div class="linha"><dt>Descrição</dt><dd class="descricao">{chamado.descricao}</dd></div>
    <div class="linha situacao">
      <dt>Situação</dt>
      <dd aria-live="polite"><Carimbo situacao={chamado.status} tamanho="ficha" /></dd>
    </div>
  </dl>
{/snippet}

<style>
  .bloco {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 26px;
    max-width: 560px;
    margin: 0 auto;
  }

  section {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
  }

  @media (min-width: 900px) {
    .duas {
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 22px;
      max-width: 1120px;
    }

    .duas .volta {
      grid-column: 1 / -1;
    }
  }

  .volta {
    margin: 0;
  }

  .volta a {
    color: inherit;
    font-weight: 600;
  }

  h1,
  h2 {
    color: var(--impresso);
    font-size: 1.35rem;
  }

  h1 {
    display: flex;
    flex-wrap: wrap;
    gap: 0 14px;
    align-items: baseline;
    justify-content: space-between;
    margin-bottom: 10px;
  }

  .numero {
    color: var(--numerador);
    font-size: 1.55rem;
    font-weight: 600;
    font-stretch: 78%;
    font-variant-numeric: tabular-nums;
    letter-spacing: 0.04em;
    white-space: nowrap;
  }

  h2 + p {
    margin: 6px 0 0;
  }

  dl {
    display: grid;
    grid-template-columns: 1fr 1fr;
    margin: 0;
    border: 1.5px solid var(--impresso);
    border-radius: 5px;
  }

  dl div {
    min-width: 0;
    padding: 5px 10px 7px;
  }

  dl div + div {
    border-left: 1px solid var(--impresso);
  }

  dl .linha {
    grid-column: 1 / -1;
    border-top: 1px solid var(--impresso);
    border-left: 0;
  }

  dt {
    color: var(--impresso);
    font-size: 0.8rem;
    font-stretch: 88%;
  }

  dd {
    margin: 0;
    color: var(--carbono);
    font-weight: 500;
    overflow-wrap: anywhere;
  }

  .titulo dd {
    font-size: 1.2rem;
    font-weight: 600;
    line-height: 1.25;
  }

  .descricao {
    white-space: pre-wrap;
  }

  .situacao dd {
    display: grid;
    place-items: center;
    min-height: 52px;
  }
</style>
