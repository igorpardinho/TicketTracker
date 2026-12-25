<script lang="ts">
  import { tick } from "svelte";
  import type { Falha } from "../lib/api";
  import { acoesDaEquipe, type Acao } from "../lib/ficha";
  import { daSituacao, type Chamado, type Situacao } from "../lib/fila";
  import { voar } from "../lib/voo";
  import BotaoBorracha from "./BotaoBorracha.svelte";

  let { situacao, campo, aoPedir, aoCarimbar }: {
    situacao: Situacao;
    // Onde o carimbo bate.
    campo: HTMLElement | undefined;
    aoPedir: (para: Situacao) => Promise<{ dados: Chamado; falha: null } | { dados: null; falha: Falha }>;
    aoCarimbar: (chamado: Chamado) => void;
  } = $props();

  const acoes = $derived(acoesDaEquipe(situacao));

  // Tempo para um toque duplo acabar. Nem todo navegador conta os dois toques como um clique duplo.
  const ESPERA_MS = 500;

  let botoes = $state<(HTMLButtonElement | undefined)[]>([]);
  let confirmando = $state<Situacao | null>(null);
  let pedidaEm = 0;
  let mudando = $state(false);
  let voando = $state<number | null>(null);
  let erro = $state<string | null>(null);

  // Outra pessoa mudou o chamado: a confirmação pedida antes não vale mais.
  // O valor derivado só avisa quando muda; a prop avisa a cada consulta, mesmo igual.
  const atual = $derived(situacao);
  $effect(() => {
    atual;
    confirmando = null;
  });

  async function acionar(acao: Acao, indice: number) {
    if (mudando) return;
    if (acao.confirmar && confirmando !== acao.para) {
      confirmando = acao.para;
      pedidaEm = performance.now();
      return;
    }
    if (acao.confirmar && performance.now() - pedidaEm < ESPERA_MS) return;
    confirmando = null;
    erro = null;
    mudando = true;
    const botao = botoes[indice];
    const folha = campo?.closest("section");
    const voo = botao && campo && folha ? voar(botao, campo, folha) : null;
    if (voo) voando = indice;
    // O carimbo só bate quando os dois chegaram: ele ao campo e a confirmação da API.
    const [{ dados, falha }] = await Promise.all([aoPedir(acao.para), voo?.chegou]);
    if (dados) aoCarimbar(dados);
    else erro = falha.status === 0
      ? "O servidor não confirmou a mudança. Confira a situação antes de tentar de novo"
      : falha.texto;
    voo?.voltar();
    voando = null;
    mudando = false;
    // O botão usado pode ter sumido com a mudança, e o foco com ele.
    await tick();
    if (document.activeElement === document.body) botoes[0]?.focus({ preventScroll: true });
  }

  function desistir(evento: Event) {
    const { target } = evento;
    const noBotao = target instanceof Node && botoes.some((b, i) => acoes[i]?.confirmar && b?.contains(target));
    if (!noBotao) confirmando = null;
  }
</script>

<!-- O Safari não dá foco a um botão clicado, então só o `focusout` não bastaria. -->
<svelte:window
  onpointerdown={desistir}
  onkeydown={(evento) => evento.key === "Escape" && (confirmando = null)}
/>

<div class="situacao" onfocusout={() => (confirmando = null)}>
  {#if acoes.length > 0}
    <div class="acoes">
      <!-- Pela posição: o foco continua no botão quando ele passa à ação seguinte. -->
      {#each acoes as acao, i}
        <BotaoBorracha
          para={acao.para}
          texto={confirmando === acao.para && acao.confirmar ? acao.confirmar : acao.texto}
          ocupado={mudando}
          longe={voando === i}
          aoClicar={() => acionar(acao, i)}
          bind:elemento={botoes[i]}
        />
      {/each}
    </div>
  {/if}
  <!-- O campo com o carimbo pode estar fora da janela. -->
  <p aria-live="polite">Situação: {daSituacao(situacao).texto}</p>
  {#if erro}<p role="alert">{erro}</p>{/if}
</div>

<style>
  .situacao {
    margin-top: 24px;
  }

  .acoes {
    display: flex;
    flex-wrap: wrap;
    gap: 16px;
  }

  p {
    margin: 14px 0 0;
    color: var(--impresso);
  }

  [role="alert"] {
    margin-top: 6px;
    color: inherit;
    font-weight: 600;
  }
</style>
