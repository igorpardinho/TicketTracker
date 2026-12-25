<script lang="ts">
  import type { FullAutoFill } from "svelte/elements";

  // Um campo do formulário de papel, com uma linha ou várias.
  let { rotulo, valor, maximo, erro, dica, travado, linhas = false, tipo = "text", autocompletar = "off", aoMudar }: {
    rotulo: string;
    valor: string;
    maximo: number;
    erro: string;
    dica: string;
    travado: boolean;
    linhas?: boolean;
    // Só valem para o campo de uma linha.
    tipo?: "text" | "email" | "password";
    autocompletar?: FullAutoFill;
    aoMudar: (valor: string) => void;
  } = $props();

  const id = $props.id();
  let campo = $state<HTMLInputElement | HTMLTextAreaElement>();
  export const focar = () => campo?.focus();

  const comuns = $derived({
    id,
    value: valor,
    maxlength: maximo,
    readonly: travado,
    "aria-invalid": erro !== "",
    "aria-describedby": `${id}-dica`,
    oninput: (evento: Event & { currentTarget: HTMLInputElement | HTMLTextAreaElement }) =>
      aoMudar(evento.currentTarget.value),
  });
</script>

<label for={id}>{rotulo}</label>
{#if linhas}
  <textarea {...comuns} bind:this={campo}></textarea>
{:else}
  <input type={tipo} autocomplete={autocompletar} {...comuns} bind:this={campo} />
{/if}
<p id="{id}-dica" class={{ erro }} aria-live="polite">{erro || dica}</p>

<style>
  label {
    display: block;
    color: var(--impresso);
    font-size: 0.875rem;
  }

  input,
  textarea {
    display: block;
    width: 100%;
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
    transition: background-size 0.45s cubic-bezier(0.2, 0.7, 0.2, 1);
  }

  input {
    height: 28px;
    padding-block: 0;
    font-size: 1.125rem;
    font-weight: 600;
  }

  textarea {
    min-height: 114px;
    max-height: 60vh;
    resize: none;
    field-sizing: content;
  }

  /* O risco de caneta sob o campo faz o papel do contorno de foco. */
  input:focus,
  textarea:focus {
    outline: 0;
    background-size: 100% 2px, auto;
  }

  p {
    min-height: 1.5em;
    margin: 4px 0 10px;
    color: var(--impresso);
    font-size: 0.875rem;
    font-weight: 600;
  }

  .erro {
    color: var(--numerador);
  }
</style>
