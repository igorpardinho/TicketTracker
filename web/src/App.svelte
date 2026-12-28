<script lang="ts">
  import { onMount, tick } from "svelte";
  import Cabecalho from "./componentes/Cabecalho.svelte";
  import Faixa from "./componentes/Faixa.svelte";
  import { navegacao } from "./lib/navegacao.svelte";
  import { destinoSeguro, resolver, tituloDaTela } from "./lib/rotas";
  import { sessao } from "./lib/sessao.svelte";
  import { surgir } from "./lib/surgir";
  import Abrir from "./telas/Abrir.svelte";
  import Capa from "./telas/Capa.svelte";
  import Canhotos from "./telas/Canhotos.svelte";
  import Contas from "./telas/Contas.svelte";
  import Entrar from "./telas/Entrar.svelte";
  import Ficha from "./telas/Ficha.svelte";
  import Fila from "./telas/Fila.svelte";
  import Senha from "./telas/Senha.svelte";
  import SemConexao from "./telas/SemConexao.svelte";

  const destino = $derived(resolver(navegacao.endereco, sessao.usuario));
  const titulo = $derived("ir" in destino ? "" : tituloDaTela(destino));

  onMount(() => {
    sessao.carregar();
  });

  $effect(() => {
    if (sessao.estado !== "pronta" || !("ir" in destino)) return;
    const acabouDeEntrar = navegacao.caminho === "/entrar" && sessao.usuario;
    const volta = navegacao.parametros.get("volta");
    navegacao.ir(acabouDeEntrar ? destinoSeguro(volta, acabouDeEntrar.perfil) : destino.ir, { trocar: true });
  });

  // O link que a pessoa seguiu desta tela, se ela voltou agora; senão, o título.
  function focar() {
    const link = navegacao.linkSeguido;
    const alvo = link && document.querySelector<HTMLElement>(`main a[href="${CSS.escape(link)}"]`);
    // A rolagem é da navegação.
    (alvo || document.querySelector("h1"))?.focus({ preventScroll: true });
  }

  // Ao trocar de tela, o foco vai para ela. Na primeira, fica com o navegador.
  let primeira = true;
  $effect(() => {
    if (sessao.estado === "sem-conexao") primeira = false;
    if (sessao.estado !== "pronta" || !titulo) return;
    document.title = `${titulo} | TicketTracker`;
    if (!primeira) {
      const { jaAnimada } = navegacao;
      // Espera a tela nova ser desenhada.
      tick().then(() => {
        if (!jaAnimada) surgir(document.querySelector("main"));
        focar();
      });
    }
    primeira = false;
  });
</script>

<svelte:document onvisibilitychange={() => !document.hidden && sessao.carregar()} />

<!-- `VITE_DEMONSTRACAO` fica escrita em cada condição: é assim que a compilação normal descarta a capa e a faixa. -->
{#if import.meta.env.VITE_DEMONSTRACAO === "true"}
  <!-- Fora das telas, para continuar igual quando elas mudam. -->
  {#if sessao.usuario}<Faixa usuario={sessao.usuario} />{/if}
{/if}
{#if sessao.estado === "carregando"}
  <p class="abrindo">Abrindo o TicketTracker</p>
{:else if sessao.estado === "sem-conexao"}
  <!-- Fora do ar, a capa ainda apresenta o projeto e aponta para o código. -->
  {#if import.meta.env.VITE_DEMONSTRACAO === "true"}<Capa />{:else}<SemConexao />{/if}
{:else if !("ir" in destino)}
  {#if destino.tela === "entrar"}
    {#if import.meta.env.VITE_DEMONSTRACAO === "true"}<Capa />{:else}<Entrar />{/if}
  {:else if sessao.usuario}
    <!-- Outra pessoa pode ter entrado em outra aba: nada do que a primeira via continua. -->
    {#key `${sessao.epoca}/${sessao.usuario.id}`}
      <Cabecalho usuario={sessao.usuario} />
      <main>
        {#if destino.tela === "fila"}
          <Fila />
        {:else if destino.tela === "canhotos"}
          <Canhotos />
        {:else if destino.tela === "abrir"}
          <Abrir usuario={sessao.usuario} />
        {:else if destino.tela === "senha"}
          <Senha usuario={sessao.usuario} />
        {:else if destino.tela === "ficha"}
          {#key destino.id}
            <Ficha id={destino.id} usuario={sessao.usuario} />
          {/key}
        {:else if destino.tela === "contas"}
          <Contas usuario={sessao.usuario} />
        {/if}
      </main>
    {/key}
  {/if}
{/if}

<style>
  main {
    padding: 40px 20px 72px;
  }

  /* Só aparece se a resposta demorar. */
  .abrindo {
    padding: 40px 20px;
    text-align: center;
    animation: aparecer 0.2s 0.5s both;
  }

  @keyframes aparecer {
    from {
      opacity: 0;
    }
  }
</style>
