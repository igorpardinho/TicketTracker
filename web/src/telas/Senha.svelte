<script lang="ts">
  import { tick } from "svelte";
  import BotaoCaneta from "../componentes/BotaoCaneta.svelte";
  import Campo from "../componentes/Campo.svelte";
  import Folha from "../componentes/Folha.svelte";
  import { avisoDeLimite } from "../lib/abertura";
  import { api, pedir } from "../lib/api";
  import { erroDaSenha, LIMITES_DA_CONTA } from "../lib/contas";
  import type { Usuario } from "../lib/rotas";
  import { sessao } from "../lib/sessao.svelte";

  // Tentar de novo com a senha antiga gastaria tentativas, se a troca tiver sido gravada.
  const NAO_CONFIRMOU =
    "O servidor não confirmou a troca. A senha nova pode já estar valendo: saia e entre com ela para conferir";

  let { usuario }: { usuario: Usuario } = $props();

  // As senhas ficam só aqui e somem com a tela.
  let senhaAtual = $state("");
  let novaSenha = $state("");
  let erros = $state.raw({ atual: "", nova: "" });
  let mostrar = $state(false);
  let enviando = $state(false);
  let erro = $state<string | null>(null);
  let trocada = $state(false);

  let campoAtual = $state<Campo>();
  let campoNova = $state<Campo>();
  let aviso = $state<HTMLElement>();
  const tipo = $derived(mostrar ? "text" : "password");

  // Diz se há algum erro, e nesse caso leva ao primeiro.
  function marcar(novos: typeof erros) {
    erros = novos;
    if (novos.atual) campoAtual?.focar();
    else if (novos.nova) campoNova?.focar();
    return novos.atual !== "" || novos.nova !== "";
  }

  function limpar() {
    senhaAtual = novaSenha = "";
    mostrar = false;
  }

  async function trocar(evento: SubmitEvent) {
    evento.preventDefault();
    if (enviando) return;
    erro = null;
    trocada = false;
    if (marcar({ atual: senhaAtual ? "" : "Escreva a senha", nova: erroDaSenha(novaSenha) })) return;

    enviando = true;
    const { falha } = await pedir(api.auth.senha.post({ senhaAtual, novaSenha }));
    enviando = false;
    if (!falha) {
      limpar();
      trocada = true;
      await tick();
      return aviso?.focus();
    }
    if (falha.status === 401) return sessao.venceu();
    erro = falha.status === 0 ? NAO_CONFIRMOU : falha.texto;
    if (falha.status === 0) limpar();
    await tick();
    if (falha.status === 403) {
      senhaAtual = "";
      campoAtual?.focar();
    }
    marcar({
      atual: falha.campos.includes("senhaAtual") ? "Confira este campo" : "",
      nova: falha.campos.includes("novaSenha") ? "Confira este campo" : "",
    });
  }
</script>

<div class="bloco">
  <Folha>
    <h1 tabindex="-1">Trocar senha</h1>
    <div role="status" tabindex="-1" bind:this={aviso}>
      {#if trocada}<p>Senha trocada. Seus outros acessos foram desconectados.</p>{/if}
    </div>
    <form onsubmit={trocar} novalidate>
      <!-- Diz ao gerenciador de senhas de quem é a conta. -->
      <input type="email" autocomplete="username" value={usuario.email} readonly hidden />
      <Campo
        rotulo="Senha atual"
        valor={senhaAtual}
        maximo={LIMITES_DA_CONTA.senha}
        erro={erros.atual}
        dica={avisoDeLimite(senhaAtual, LIMITES_DA_CONTA.senha)}
        travado={enviando}
        {tipo}
        autocompletar="current-password"
        aoMudar={(valor) => {
          senhaAtual = valor;
          erros = { ...erros, atual: "" };
        }}
        bind:this={campoAtual}
      />
      <Campo
        rotulo="Senha nova"
        valor={novaSenha}
        maximo={LIMITES_DA_CONTA.senha}
        erro={erros.nova}
        dica={avisoDeLimite(novaSenha, LIMITES_DA_CONTA.senha)}
        travado={enviando}
        {tipo}
        autocompletar="new-password"
        aoMudar={(valor) => {
          novaSenha = valor;
          erros = { ...erros, nova: "" };
        }}
        bind:this={campoNova}
      />
      <label><input type="checkbox" bind:checked={mostrar} /> Mostrar senhas</label>
      {#if erro}<p role="alert">{erro}</p>{/if}
      <BotaoCaneta tipo="submit" ocupado={enviando}>Trocar senha</BotaoCaneta>
    </form>
  </Folha>
</div>

<style>
  .bloco {
    max-width: 440px;
    margin: 0 auto;
  }

  h1 {
    color: var(--impresso);
    font-size: 1.6rem;
  }

  form {
    margin-top: 18px;
  }

  label {
    display: flex;
    gap: 8px;
    align-items: center;
    width: fit-content;
    margin-bottom: 18px;
    color: var(--impresso);
  }

  input[type="checkbox"] {
    width: 18px;
    height: 18px;
    margin: 0;
    accent-color: var(--carbono);
  }

  p {
    margin: 0 0 14px;
    color: var(--numerador);
    font-weight: 600;
  }

  [role="status"] {
    outline-offset: 2px;
  }

  [role="status"] p {
    margin: 14px 0 0;
    color: var(--impresso);
  }
</style>
