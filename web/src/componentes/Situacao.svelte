<script lang="ts">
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

  let botoes = $state<(HTMLButtonElement | undefined)[]>([]);
  let confirmando = $state<Situacao | null>(null);
  let mudando = $state(false);
  let voando = $state<number | null>(null);
  let erro = $state<string | null>(null);

  async function acionar(acao: Acao, indice: number) {
    if (mudando) return;
    if (acao.confirmar && confirmando !== acao.para) {
      confirmando = acao.para;
      return;
    }
    confirmando = null;
    erro = null;
    mudando = true;
    const botao = botoes[indice];
    const voo = botao && campo ? voar(botao, campo) : null;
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
