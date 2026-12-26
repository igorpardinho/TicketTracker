<script lang="ts">
  import { onMount } from "svelte";
  import { api, pedir } from "../lib/api";
  import { apiDaDemonstracao } from "../lib/api-demonstracao";
  import { PERFIS, quantoFalta } from "../lib/capa";
  import { destinoDaTroca, fichaAberta } from "../lib/faixa";
  import { navegacao } from "../lib/navegacao.svelte";
  import type { Perfil, Usuario } from "../lib/rotas";
  import { sessao } from "../lib/sessao.svelte";

  const MINUTO_MS = 60_000;

  let { usuario }: { usuario: Usuario } = $props();

  let expiraEm = $state<string | null>(null);
  let agora = $state.raw(new Date());
  let ocupado = $state(false);
  let erro = $state<string | null>(null);
  // Muda a cada consulta, para uma antiga não desfazer a mais nova.
  let vez = 0;

  async function consultar() {
    const estaVez = ++vez;
    const { dados } = await pedir(apiDaDemonstracao.demonstracao.get());
    if (estaVez !== vez || !dados) return;
    expiraEm = dados.expiraEm;
    agora = new Date();
  }

  onMount(() => {
    consultar();
    const relogio = setInterval(() => {
      agora = new Date();
      // O servidor confirma que a visita terminou, e a capa explica.
      if (expiraEm && new Date(expiraEm) <= agora) sessao.carregar();
    }, MINUTO_MS);
    return () => clearInterval(relogio);
  });

  function atualizarSeVisivel() {
    if (!document.hidden && !ocupado) consultar();
  }

  async function podeVerFicha(perfil: Perfil) {
    const id = fichaAberta(navegacao.caminho);
    if (id === null || perfil !== "solicitante") return true;
    return (await pedir(api.chamados({ id }).get())).falha === null;
  }

  async function trocar(perfil: Perfil) {
    if (ocupado) return;
    ocupado = true;
    erro = null;
    const { dados, falha } = await pedir(apiDaDemonstracao.demonstracao.entrar.post({ perfil }));
    if (dados) {
      const destino = destinoDaTroca(navegacao.caminho, perfil, await podeVerFicha(perfil));
      if (destino !== navegacao.caminho) navegacao.ir(destino);
      sessao.assumir(dados);
    } else {
      erro = falha.texto;
    }
    ocupado = false;
  }
</script>

<svelte:document onvisibilitychange={atualizarSeVisivel} />

<section aria-label="Demonstração">
  <div class="linha">
    <strong>Demonstração</strong>
    <span class="prazo">{expiraEm ? `Some em ${quantoFalta(expiraEm, agora)}` : ""}</span>
    <div class="perfis" role="group" aria-label="Ver como">
      <span aria-hidden="true">Ver como:</span>
      {#each PERFIS as { perfil, nome, email } (perfil)}
        <button
          type="button"
          aria-pressed={usuario.email === email}
          aria-disabled={ocupado}
          onclick={() => usuario.email === email || trocar(perfil)}>{nome}</button
        >
      {/each}
    </div>
  </div>
  {#if erro}<p role="alert">{erro}</p>{/if}
</section>

<style>
  section {
    border-bottom: 1px solid color-mix(in srgb, var(--tinta-da-bancada) 35%, transparent);
    background: color-mix(in srgb, var(--bancada) 82%, var(--branca));
    font-size: 0.9375rem;
  }

  .linha {
    display: flex;
    flex-wrap: wrap;
    gap: 2px 24px;
    align-items: center;
    max-width: 1160px;
    margin: 0 auto;
    padding: 6px 20px;
  }

  strong {
    font-stretch: 80%;
  }

  .perfis {
    display: flex;
    gap: 4px;
    align-items: center;
  }

  button {
    padding: 5px 9px;
    border: 1.5px solid transparent;
    border-radius: 5px;
    background: none;
    font-weight: 600;
    text-decoration: underline;
    text-underline-offset: 3px;
    cursor: pointer;
  }

  button[aria-pressed="true"] {
    border-color: currentColor;
    text-decoration: none;
    cursor: default;
  }

  button[aria-disabled="true"] {
    cursor: progress;
  }

  .prazo {
    order: 1;
    margin-left: auto;
  }

  /* Duas linhas: o prazo sobe, e os perfis ficam com a segunda. */
  @media (max-width: 640px) {
    .prazo {
      order: 0;
    }

    .perfis {
      margin-left: -4px;
    }
  }

  p {
    max-width: 1160px;
    margin: 0 auto;
    padding: 0 20px 8px;
    font-weight: 600;
  }
</style>
