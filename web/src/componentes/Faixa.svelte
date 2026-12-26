<script lang="ts">
  import { onMount, tick } from "svelte";
  import { api, pedir } from "../lib/api";
  import { apiDaDemonstracao } from "../lib/api-demonstracao";
  import { PERFIS, quantoFalta } from "../lib/capa";
  import { destinoDaTroca, fichaAberta } from "../lib/faixa";
  import { navegacao } from "../lib/navegacao.svelte";
  import { type Perfil, telaInicial, type Usuario } from "../lib/rotas";
  import { sessao } from "../lib/sessao.svelte";
  import { anotarVisita, esquecerVisita } from "../lib/visita";

  const MINUTO_MS = 60_000;

  let { usuario }: { usuario: Usuario } = $props();

  let expiraEm = $state<string | null>(null);
  let agora = $state.raw(new Date());
  let ocupado = $state(false);
  let confirmando = $state(false);
  let recomecando = $state(false);
  let botaoRecomecar = $state<HTMLButtonElement>();
  let erro = $state<string | null>(null);
  // Muda a cada consulta, para uma antiga não desfazer a mais nova.
  let vez = 0;

  // Diz se a visita é outra, trocada por outra aba ou por um pedido que ficou sem resposta.
  // `entrou`: quem a API acabou de confirmar. Sem isso, pergunta a ela, porque a troca pode ter sido com outro perfil.
  async function consultar(entrou?: Usuario) {
    const estaVez = ++vez;
    const { dados } = await pedir(apiDaDemonstracao.demonstracao.get());
    if (estaVez !== vez || !dados) return false;
    expiraEm = dados.expiraEm;
    agora = new Date();
    if (!anotarVisita(dados.expiraEm)) return false;
    // A sessão pode ter vencido durante a consulta.
    const atual = entrou ?? sessao.usuario;
    if (atual) sessao.trocarVisita(atual);
    else sessao.esquecerTudo();
    if (!entrou) await sessao.carregar();
    return true;
  }

  function irParaOInicio(perfil: Perfil) {
    const destino = telaInicial(perfil);
    if (destino !== navegacao.endereco) navegacao.ir(destino);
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
      // Se a visita tinha acabado, o servidor criou outra.
      const outra = await consultar(dados);
      const destino = outra ? telaInicial(perfil) : destinoDaTroca(navegacao.caminho, perfil, await podeVerFicha(perfil));
      if (destino !== navegacao.caminho) navegacao.ir(destino);
      sessao.assumir(dados);
    } else {
      erro = falha.texto;
    }
    ocupado = false;
  }

  async function recomecar(evento: MouseEvent) {
    // O segundo clique de um clique duplo não confirma.
    if (ocupado || evento.detail > 1) return;
    erro = null;
    if (!confirmando) {
      confirmando = true;
      return;
    }
    confirmando = false;
    ocupado = recomecando = true;
    const { perfil } = usuario;
    const { dados, falha } = await pedir(apiDaDemonstracao.demonstracao.recomecar.post({ perfil }));
    if (dados) {
      // A próxima consulta traz o prazo novo, e não pode achar que a visita mudou outra vez.
      esquecerVisita();
      irParaOInicio(perfil);
      sessao.trocarVisita(dados);
      await consultar();
    } else if (falha.status === 401) {
      sessao.venceu();
    } else if (await consultar()) {
      irParaOInicio(perfil);
    } else {
      erro = falha.texto;
    }
    ocupado = recomecando = false;
  }

  async function desistir(evento: KeyboardEvent) {
    if (evento.key !== "Escape" || !confirmando) return;
    confirmando = false;
    await tick();
    botaoRecomecar?.focus();
  }
</script>

<svelte:document onvisibilitychange={atualizarSeVisivel} />
<svelte:window onkeydown={desistir} />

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
    <button
      type="button"
      class="recomecar"
      aria-disabled={ocupado}
      onclick={recomecar}
      onkeydown={(evento) => evento.repeat && evento.key === "Enter" && evento.preventDefault()}
      onblur={() => (confirmando = false)}
      bind:this={botaoRecomecar}
    >
      {recomecando ? "Preparando o seu espaço..." : confirmando ? "Apagar tudo e recomeçar?" : "Recomeçar"}
    </button>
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

  .recomecar {
    order: 2;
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

    .linha {
      column-gap: 6px;
    }

    button {
      padding-inline: 7px;
    }

    .recomecar {
      margin: 0 -7px 0 auto;
    }
  }

  p {
    max-width: 1160px;
    margin: 0 auto;
    padding: 0 20px 8px;
    font-weight: 600;
  }
</style>
