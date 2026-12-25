<script lang="ts">
  import type { Falha } from "../lib/api";
  import { rascunhos, type Via } from "../lib/rascunhos";
  import BotaoCaneta from "./BotaoCaneta.svelte";

  let { chamadoId, usuarioId, via, rotulo, textoDoBotao, fechado, aoEnviar }: {
    chamadoId: number;
    usuarioId: number;
    via: Via;
    rotulo: string;
    textoDoBotao: string;
    fechado: boolean;
    aoEnviar: (texto: string) => Promise<Falha | null>;
  } = $props();

  // O limite da API.
  const MAXIMO = 5_000;
  const id = $props.id();

  // O que a pessoa digita é só dela: as atualizações do chamado não mexem aqui.
  const rascunho = $derived(rascunhos.ler(usuarioId, chamadoId, via));
  const { texto, enviando, erro } = $derived(rascunho);
  let vazio = $state(false);
  let enviada = $state(false);
  let formulario = $state<HTMLFormElement>();
  let campo = $state<HTMLTextAreaElement>();

  function mudou(novo: string) {
    vazio = enviada = false;
    rascunhos.escrever(usuarioId, chamadoId, via, novo);
  }

  async function enviar(evento: SubmitEvent) {
    evento.preventDefault();
    if (enviando) return;
    enviada = false;
    vazio = !texto.trim();
    if (vazio) return campo?.focus();

    // Se a pessoa sair da ficha durante o envio, as props deixam de valer.
    const dono = usuarioId;
    const chamado = chamadoId;
    const folha = via;
    rascunhos.comecarEnvio(dono, chamado, folha);
    const falha = await aoEnviar(texto);
    // Com a sessão vencida, a pessoa vai para a tela de login, que já explica.
    if (falha) return rascunhos.falhou(dono, chamado, folha, falha.status === 401 ? null : falha.texto);
    rascunhos.entregue(dono, chamado, folha);
    enviada = true;
    // Quem foi escrever na outra via ou ler o começo da conversa continua onde está.
    const foco = document.activeElement;
    if (foco === document.body || formulario?.contains(foco)) campo?.focus({ preventScroll: true });
  }
</script>

<!-- Se fecharem o chamado durante a digitação, o texto continua aqui para ser copiado. -->
{#if !fechado || texto}
  <form onsubmit={enviar} novalidate bind:this={formulario}>
    <label for={id}>{rotulo}</label>
    <textarea
      {id}
      value={texto}
      oninput={(evento) => mudou(evento.currentTarget.value)}
      maxlength={MAXIMO}
      readonly={fechado || enviando}
      aria-invalid={vazio}
      aria-describedby="{id}-dica"
      bind:this={campo}
    ></textarea>
    <p id="{id}-dica" class="dica">{vazio ? "Escreva antes de enviar" : ""}</p>
    {#if erro}<p role="alert">{erro}</p>{/if}
    <div class="acoes">
      {#if !fechado}<BotaoCaneta tipo="submit" ocupado={enviando}>{textoDoBotao}</BotaoCaneta>{/if}
      <span aria-live="polite">{enviada ? (via === "branca" ? "Resposta enviada" : "Anotação guardada") : ""}</span>
    </div>
  </form>
{/if}

<style>
  form {
    margin-top: 18px;
  }

  label {
    display: block;
    color: var(--impresso);
    font-size: 0.85rem;
  }

  textarea {
    display: block;
    width: 100%;
    min-height: 58px;
    max-height: 60vh;
    padding: 1px 4px;
    border: 0;
    border-radius: 0;
    background:
      linear-gradient(var(--carbono), var(--carbono)) 0 100% / 0 2px no-repeat,
      repeating-linear-gradient(
          transparent 0 27px,
          color-mix(in srgb, var(--impresso) 55%, transparent) 27px 28px
        )
        local;
    color: var(--carbono);
    font-weight: 500;
    line-height: 28px;
    resize: none;
    field-sizing: content;
    transition: background-size 0.45s cubic-bezier(0.2, 0.7, 0.2, 1);
  }

  /* O risco de caneta sob o campo faz o papel do contorno de foco. */
  textarea:focus {
    outline: 0;
    background-size: 100% 2px, auto;
  }

  p {
    margin: 6px 0 0;
    font-weight: 600;
  }

  .dica:empty {
    margin: 0;
  }

  .acoes {
    display: flex;
    flex-wrap: wrap;
    gap: 10px 16px;
    align-items: center;
    margin-top: 14px;
  }
</style>
