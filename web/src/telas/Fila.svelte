<script lang="ts">
  import { tick } from "svelte";
  import Aviso from "../componentes/Aviso.svelte";
  import BotaoCaneta from "../componentes/BotaoCaneta.svelte";
  import Tira from "../componentes/Tira.svelte";
  import { api, pedir } from "../lib/api";
  import { Consulta } from "../lib/consulta.svelte";
  import { contar, daSituacao, enderecoDaFila, filaVazia, filtrar, lerSituacao, SITUACOES, temBusca } from "../lib/fila";
  import { memoria } from "../lib/memoria";
  import { navegacao, seguirLink } from "../lib/navegacao.svelte";
  import { surgir } from "../lib/surgir";

  // Centenas de fichas de uma vez deixariam a tela pesada.
  const POR_VEZ = 50;

  const consulta = new Consulta("chamados", () => pedir(api.chamados.get()));
  $effect(() => consulta.iniciar());

  const situacao = $derived(lerSituacao(navegacao.parametros.get("situacao")));
  const busca = $derived(navegacao.parametros.get("busca") ?? "");
  const buscando = $derived(temBusca(busca));
  const contagem = $derived(consulta.dados && contar(consulta.dados));
  const achados = $derived(consulta.dados && filtrar(consulta.dados, { situacao, busca }));

  const vazia = $derived(contagem && filaVazia(situacao, contagem));

  // Cada situação e busca lembra quantas fichas mostrava, inclusive ao voltar de um chamado.
  const PEDIDAS = "fila/pedidas";
  let pedidas = $state.raw(memoria.ler<Record<string, number>>(PEDIDAS) ?? {});
  const quantas = $derived(pedidas[navegacao.endereco] ?? POR_VEZ);

  let campo: HTMLInputElement;
  let divisorias = $state<HTMLElement>();
  let lista = $state<HTMLElement>();

  // Ao trocar de divisória, a lista nova surge. Ao chegar na fila, quem surge é a tela inteira.
  let mostrada: typeof situacao | undefined;
  $effect(() => {
    if (mostrada && mostrada !== situacao && !navegacao.jaAnimada) tick().then(() => surgir(lista));
    mostrada = situacao;
  });

  // Troca o endereço atual: um Voltar sai da fila, em vez de desfazer letra por letra.
  const buscar = (texto: string) => navegacao.ir(enderecoDaFila({ situacao, busca: texto }), { trocar: true });

  function limpar() {
    buscar("");
    campo.focus();
  }

  async function mostrarMais() {
    const primeiraNova = quantas;
    pedidas = { ...pedidas, [navegacao.endereco]: quantas + POR_VEZ };
    memoria.guardar(PEDIDAS, pedidas);
    await tick();
    lista?.querySelectorAll("a")[primeiraNova]?.focus();
  }

  // O link some junto com o aviso de vazio, então o foco vai para a divisória aberta.
  async function verOutra(evento: MouseEvent & { currentTarget: HTMLAnchorElement }) {
    seguirLink(evento);
    if (!evento.defaultPrevented) return;
    await tick();
    divisorias?.querySelector<HTMLElement>("[aria-current]")?.focus();
  }
</script>

<div class="fila">
  <div class="topo">
    <h1 tabindex="-1">Fila</h1>
    <label>
      Buscar por título, número ou solicitante
      <input
        type="search"
        autocomplete="off"
        value={busca}
        oninput={(evento) => buscar(evento.currentTarget.value)}
        bind:this={campo}
      />
    </label>
  </div>

  {#if !buscando}
    <nav aria-label="Situação" bind:this={divisorias}>
      {#each SITUACOES as { valor, divisoria } (valor)}
        <a
          href={enderecoDaFila({ situacao: valor, busca: "" })}
          onclick={seguirLink}
          aria-current={valor === situacao ? "page" : undefined}
        >
          {divisoria}
          {#if contagem}<span>{contagem[valor]}</span>{/if}
        </a>
      {/each}
    </nav>
  {/if}

  <Aviso {consulta} />

  {#if achados && contagem}
    <p class="total" aria-live="polite">
      {#if buscando && achados.length > 0}
        {achados.length} {achados.length === 1 ? "resultado" : "resultados"} em todas as situações
      {:else if buscando}
        Nada encontrado para “{busca.trim()}”
      {/if}
    </p>

    {#if achados.length > 0}
      <ul aria-label="Chamados" bind:this={lista}>
        {#each achados.slice(0, quantas) as chamado (chamado.id)}
          <li><Tira {chamado} mostrarSituacao={buscando} /></li>
        {/each}
      </ul>
      {#if achados.length > quantas}
        <div class="mais"><BotaoCaneta aoClicar={mostrarMais}>Mostrar mais</BotaoCaneta></div>
      {/if}
    {:else if buscando}
      <BotaoCaneta aoClicar={limpar}>Limpar busca</BotaoCaneta>
    {:else if vazia}
      <p class="vazia">
        {vazia.texto}
        {#if vazia.ver}
          <a href={enderecoDaFila({ situacao: vazia.ver, busca: "" })} onclick={verOutra}>
            Ver {daSituacao(vazia.ver).divisoria.toLowerCase()}
          </a>
        {/if}
      </p>
    {/if}
  {/if}
</div>

<style>
  .fila {
    --tinta-do-botao: var(--tinta-da-bancada);
    max-width: 780px;
    margin: 0 auto;
  }

  .topo {
    display: flex;
    flex-wrap: wrap;
    gap: 14px 40px;
    align-items: end;
    justify-content: space-between;
    margin-bottom: 22px;
  }

  h1 {
    font-size: 2rem;
  }

  label {
    flex: 0 1 380px;
    min-width: 0;
    font-stretch: 88%;
  }

  input {
    display: block;
    width: 100%;
    padding: 5px 2px;
    border: 0;
    border-bottom: 2px solid var(--tinta-da-bancada);
    border-radius: 0;
    background: none;
    font-weight: 600;
    appearance: none;
  }

  nav {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 26px;
    margin-bottom: 18px;
  }

  nav a {
    padding: 6px 0;
    color: inherit;
    font-weight: 600;
    text-decoration: none;
    background: linear-gradient(currentColor, currentColor) 0 100% / 0 3px no-repeat;
    transition: background-size 0.25s;
  }

  nav a:hover,
  nav a[aria-current] {
    background-size: 100% 3px;
  }

  nav span {
    margin-left: 3px;
    font-weight: 400;
    font-variant-numeric: tabular-nums;
  }

  .total {
    margin: 0;
    font-weight: 600;
    overflow-wrap: anywhere;
  }

  .total:not(:empty) {
    margin-bottom: 18px;
  }

  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li + li {
    margin-top: -15px;
  }

  .mais {
    margin-top: 26px;
    text-align: center;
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
