<script lang="ts">
  import { tick } from "svelte";
  import Aviso from "../componentes/Aviso.svelte";
  import Carimbo from "../componentes/Carimbo.svelte";
  import Conversa from "../componentes/Conversa.svelte";
  import Resposta from "../componentes/Resposta.svelte";
  import Situacao from "../componentes/Situacao.svelte";
  import Vias from "../componentes/Vias.svelte";
  import { api, pedir } from "../lib/api";
  import { Consulta, lerGuardado, mudarGuardado } from "../lib/consulta.svelte";
  import { conversaPublica, type Chamado } from "../lib/fila";
  import { dataHora, numero } from "../lib/formato";
  import { seguirVolta } from "../lib/navegacao.svelte";
  import { telaInicial, type Usuario } from "../lib/rotas";
  import { sessao } from "../lib/sessao.svelte";

  const FECHADO = "Este chamado foi fechado e não recebe comentários.";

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

  let vias = $state<ReturnType<typeof Vias>>();
  let novo = $state<number>();

  async function comentar(texto: string, interno: boolean) {
    const { dados: comentario, falha } = await pedir(api.chamados({ id }).comentarios.post({ texto, interno }));
    if (comentario) {
      novo = comentario.id;
      if (!interno) vias?.pular();
      consulta.mudar(({ chamado, comentarios }) => ({
        chamado,
        // Uma consulta pode ter trazido o comentário antes desta resposta.
        comentarios: [...comentarios.filter((c) => c.id !== comentario.id), comentario],
      }));
    } else if (falha.status === 401) {
      sessao.venceu();
    } else {
      // O chamado pode ter mudado, ou o comentário ter sido gravado sem a confirmação chegar.
      // Enquanto a conversa não chega, não dá para enviar de novo.
      const emDia = await consulta.refazer();
      focarSeFechou();
      if (falha.status === 0) {
        const texto = emDia
          ? "O servidor não confirmou o envio. Confira se ela já aparece na conversa antes de enviar de novo"
          : "O servidor não confirmou o envio, e a conversa não pôde ser atualizada. Espere a conexão voltar para ver se a mensagem chegou";
        return { ...falha, texto };
      }
    }
    return falha;
  }

  let campoDaSituacao = $state<HTMLElement>();
  let fraseDeFechado = $state<HTMLElement>();
  let fraseNaInterna = $state<HTMLElement>();
  let carimbada = $state<Chamado["status"]>();

  async function pedirSituacao(status: Chamado["status"]) {
    const resultado = await pedir(api.chamados({ id }).status.patch({ status }));
    if (resultado.falha?.status === 401) sessao.venceu();
    else if (resultado.falha) await consulta.refazer();
    focarSeFechou();
    return resultado;
  }

  function carimbar(chamado: Chamado) {
    carimbada = chamado.status;
    vias?.ondular();
    consulta.mudar(({ comentarios }) => ({ chamado, comentarios }));
    mudarGuardado<Chamado[]>("chamados", (fila) => fila.map((c) => (c.id === chamado.id ? chamado : c)));
    focarSeFechou();
  }

  // Ao fechar, os botões somem, e o foco que estava neles se perderia.
  async function focarSeFechou() {
    await tick();
    if (document.activeElement === document.body) (fraseNaInterna ?? fraseDeFechado)?.focus({ preventScroll: true });
  }

  const daEquipe = $derived(usuario.perfil !== "solicitante");
  const inexistente = $derived(consulta.falha?.status === 404);
  const dados = $derived(inexistente ? undefined : consulta.dados);
  // Vindo da fila, o chamado já é conhecido: a folha abre preenchida, e só a conversa falta.
  // svelte-ignore state_referenced_locally
  const daFila = lerGuardado<Chamado[]>("chamados")?.find((c) => c.id === id);
  const chamado = $derived(inexistente ? undefined : (dados?.chamado ?? daFila));
  const fechado = $derived(dados?.chamado.status === "fechado");
</script>

<p class="volta">
  <a href={telaInicial(usuario.perfil)} onclick={seguirVolta}>
    {daEquipe ? "Voltar para a fila" : "Voltar para meus chamados"}
  </a>
</p>

<!-- O solicitante não sabe que existe outra via. -->
<Vias
  semente={id}
  nomeDaBranca={daEquipe ? "Via do solicitante" : "Ordem de serviço"}
  anotacoes={dados?.comentarios.filter((c) => c.interno).length ?? 0}
  amarela={daEquipe && !inexistente ? interna : undefined}
  bind:this={vias}
>
  {#snippet branca()}
    <h1 tabindex="-1">Ordem de serviço <span class="numero">nº {numero(id)}</span></h1>
    {#if inexistente}
      <p>Este chamado não existe ou não é seu</p>
    {:else if dados || consulta.falha || !chamado}
      <Aviso {consulta} />
    {/if}
    {#if chamado}
      {@render campos(chamado)}
    {/if}
    {#if chamado && !dados && !consulta.falha}
      <p class="buscando">Buscando a conversa</p>
    {/if}
    {#if dados}
      <Conversa comentarios={conversaPublica(dados.comentarios)} vazia="Nenhuma resposta ainda." {novo} />
      {#if fechado}<p class="aviso" tabindex="-1" bind:this={fraseDeFechado}>{FECHADO}</p>{/if}
      <Resposta
        chamadoId={id}
        usuarioId={usuario.id}
        via="branca"
        rotulo={daEquipe ? `Resposta para ${dados.chamado.usuario.nome}` : "Sua resposta"}
        textoDoBotao="Responder"
        {fechado}
        aoEnviar={(texto) => comentar(texto, false)}
      />
      {#if daEquipe}
        <Situacao
          situacao={dados.chamado.status}
          campo={campoDaSituacao}
          aoPedir={pedirSituacao}
          aoCarimbar={carimbar}
        />
      {/if}
    {/if}
  {/snippet}
</Vias>

{#snippet interna(brancaCoberta: boolean)}
  <h2>Via interna</h2>
  <!-- Em tela estreita, os avisos da branca ficam fora da vista. -->
  {#if brancaCoberta && dados}<Aviso {consulta} />{/if}
  {#if dados}
    <p>A conversa inteira, com o que só a equipe lê.</p>
    <Conversa comentarios={dados.comentarios} vazia="Nada escrito ainda." {novo} />
    {#if fechado && brancaCoberta}<p class="aviso" tabindex="-1" bind:this={fraseNaInterna}>{FECHADO}</p>{/if}
    <Resposta
      chamadoId={id}
      usuarioId={usuario.id}
      via="amarela"
      rotulo="Anotação para a equipe"
      textoDoBotao="Anotar"
      {fechado}
      aoEnviar={(texto) => comentar(texto, true)}
    />
  {/if}
{/snippet}

{#snippet campos(chamado: Chamado)}
  <dl>
    <div><dt>Solicitante</dt><dd>{chamado.usuario.nome}</dd></div>
    <div><dt>Aberto em</dt><dd><time datetime={chamado.dataCriacao}>{dataHora(chamado.dataCriacao)}</time></dd></div>
    <div class="linha titulo"><dt>Problema</dt><dd>{chamado.titulo}</dd></div>
    <div class="linha"><dt>Descrição</dt><dd class="descricao">{chamado.descricao}</dd></div>
    <div class="linha situacao">
      <dt>Situação</dt>
      <!-- Para a equipe, quem anuncia a mudança é o texto junto aos botões. -->
      <dd aria-live={daEquipe ? undefined : "polite"} bind:this={campoDaSituacao}>
        {#key chamado.status}
          <Carimbo situacao={chamado.status} tamanho="ficha" bate={carimbada === chamado.status} />
        {/key}
      </dd>
    </div>
  </dl>
{/snippet}

<style>
  .volta {
    max-width: 560px;
    margin: 0 auto 26px;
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

  .aviso {
    margin: 18px 0 0;
    font-weight: 600;
  }

  /* Só aparece se a resposta demorar. */
  .buscando {
    margin: 18px 0 0;
    animation: aparecer 0.2s 0.5s both;
  }

  @keyframes aparecer {
    from {
      opacity: 0;
    }
  }

  h2 ~ p:not(.aviso) {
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
