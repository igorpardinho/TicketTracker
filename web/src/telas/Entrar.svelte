<script lang="ts">
  import { tick } from "svelte";
  import BotaoCaneta from "../componentes/BotaoCaneta.svelte";
  import Folha from "../componentes/Folha.svelte";
  import { sessao } from "../lib/sessao.svelte";

  let email = $state("");
  let senha = $state("");
  let enviando = $state(false);
  let erro = $state<string | null>(null);
  let campoSenha: HTMLInputElement;

  async function entrar(evento: SubmitEvent) {
    evento.preventDefault();
    // Cada envio conta para o limite de tentativas, então um clique duplo não pode virar dois.
    if (enviando) return;
    enviando = true;
    erro = null;
    const falha = await sessao.entrar(email, senha);
    enviando = false;
    erro = falha?.texto ?? null;
    // Só apaga a senha que a API recusou; sem rede, ela pode estar certa.
    if (falha?.status !== 401) return;
    senha = "";
    await tick();
    campoSenha.focus();
  }
</script>

<main>
  <Folha>
    <h1 tabindex="-1">Entrar</h1>
    <form onsubmit={entrar}>
      <label for="email">E-mail</label>
      <input id="email" type="email" autocomplete="username" required maxlength="255" bind:value={email} />
      <label for="senha">Senha</label>
      <input
        id="senha"
        type="password"
        autocomplete="current-password"
        required
        maxlength="128"
        bind:value={senha}
        bind:this={campoSenha}
      />
      {#if erro}<p role="alert">{erro}</p>{/if}
      <BotaoCaneta tipo="submit" ocupado={enviando}>Entrar</BotaoCaneta>
    </form>
    <p class="ajuda">Não tem conta? Peça a um administrador.</p>
  </Folha>
</main>

<style>
  main {
    max-width: 440px;
    margin: 0 auto;
    padding: clamp(40px, 14vh, 140px) 20px 72px;
  }

  h1 {
    color: var(--impresso);
    font-size: 1.6rem;
  }

  form {
    margin-top: 18px;
  }

  label {
    display: block;
    color: var(--impresso);
    font-size: 0.875rem;
  }

  input {
    display: block;
    width: 100%;
    margin-bottom: 18px;
    padding: 4px 2px;
    border: 0;
    border-bottom: 1px solid var(--impresso);
    border-radius: 0;
    background: linear-gradient(var(--carbono), var(--carbono)) 0 100% / 0 2px no-repeat;
    color: var(--carbono);
    font-size: 1.125rem;
    font-weight: 500;
    transition: background-size 0.45s cubic-bezier(0.2, 0.7, 0.2, 1);
  }

  /* No campo, a linha de caneta embaixo é o indicador de foco. */
  input:focus {
    outline: none;
    background-size: 100% 2px;
    border-color: var(--carbono);
  }

  [role="alert"] {
    margin: 0 0 16px;
    color: var(--numerador);
    font-weight: 600;
  }

  .ajuda {
    margin: 22px 0 0;
    color: var(--impresso);
    font-size: 0.875rem;
  }
</style>
