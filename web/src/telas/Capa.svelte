<script module lang="ts">
  import { pedir } from "../lib/api";
  import { apiDaDemonstracao } from "../lib/api-demonstracao";
  import { avisoDaCapa, type SituacaoDaVisita, visitaValendo } from "../lib/capa";
  import type { Perfil } from "../lib/rotas";
  import { sessao } from "../lib/sessao.svelte";
  import { anotarVisita, esquecerVisita } from "../lib/visita";

  const DEMORA_MS = 3_000;
  const FORA_DO_AR = "A demonstração pode estar fora do ar. Tente entrar ou veja o código no GitHub";

  // Fora do componente: o Voltar do navegador recria a capa, e a entrada em curso precisa continuar travando os botões.
  let situacao = $state.raw<SituacaoDaVisita | null>(null);
  let aviso = $state<string | null>(null);
  let entrandoComo = $state<Perfil | null>(null);
  let demorando = $state(false);
  let erro = $state<string | null>(null);
  // Muda a cada consulta, para uma antiga não desfazer a mais nova.
  let vez = 0;

  // Também acorda o servidor enquanto a pessoa lê, então a capa não espera por ela.
  async function consultar() {
    const estaVez = ++vez;
    const { dados } = await pedir(apiDaDemonstracao.demonstracao.get());
    if (estaVez === vez) {
      if (dados) situacao = dados;
      // Outra aba pode ter criado uma visita nova.
      if (dados && anotarVisita(dados.expiraEm)) sessao.esquecerTudo();
      aviso = dados ? avisoDaCapa(dados, new Date()) : FORA_DO_AR;
    }
    return dados;
  }

  function abrir() {
    if (entrandoComo) return;
    situacao = null;
    aviso = null;
    erro = null;
    consultar();
  }

  // A capa pode ficar aberta por horas, e o aviso envelhece.
  function atualizarSeVisivel() {
    if (!document.hidden && !entrandoComo) consultar();
  }

  async function entrar(perfil: Perfil) {
    // Dois pedidos juntos criariam duas visitas.
    if (entrandoComo) return;
    entrandoComo = perfil;
    erro = null;
    // As contas têm os mesmos números em toda visita: o que sobrou da anterior apareceria na nova.
    // Antes do pedido, porque a visita pode ser criada e a resposta se perder.
    if (!visitaValendo(situacao, new Date())) {
      sessao.esquecerTudo();
      esquecerVisita();
    }
    const relogio = setTimeout(() => (demorando = true), DEMORA_MS);
    const { dados, falha } = await pedir(apiDaDemonstracao.demonstracao.entrar.post({ perfil }));
    clearTimeout(relogio);
    demorando = false;
    if (dados) {
      sessao.assumir(dados);
    } else {
      const atual = await consultar();
      const cheia = atual && !atual.vaga && !visitaValendo(atual, new Date());
      erro = cheia ? null : falha.texto;
    }
    entrandoComo = null;
  }
</script>

<script lang="ts">
  import { onMount } from "svelte";
  import BotaoCaneta from "../componentes/BotaoCaneta.svelte";
  import Folha from "../componentes/Folha.svelte";
  import FormularioDeEntrada from "../componentes/FormularioDeEntrada.svelte";
  import { PERFIS } from "../lib/capa";

  let comSenha = $state(false);

  onMount(abrir);
</script>

<svelte:document onvisibilitychange={atualizarSeVisivel} />

<main>
  <Folha>
    <h1 tabindex="-1">TicketTracker</h1>
    <p class="frase">Chamados como ordens de serviço em papel carbono. Entre e mexa à vontade.</p>
    <p class="aviso" role="status">{aviso ?? ""}</p>

    <ul>
      {#each PERFIS as { perfil, nome, faz } (perfil)}
        <li>
          <BotaoCaneta ocupado={entrandoComo !== null} aoClicar={() => entrar(perfil)}>
            {entrandoComo === perfil ? "Preparando o seu espaço..." : `${nome}, ${perfil}`}
          </BotaoCaneta>
          <span>{faz}</span>
        </li>
      {/each}
    </ul>
    <p class="espera" role="status">{demorando ? "O primeiro acesso demora um pouco mais" : ""}</p>
    {#if erro}<p role="alert">{erro}</p>{/if}

    <div class="rodape">
      <p>Tudo é fictício, só você vê, e some em 24 h. Não coloque dados reais.</p>
      <p>A senha dos três perfis é <strong>demonstracao</strong>.</p>
      <p class="saidas">
        <button type="button" aria-expanded={comSenha} onclick={() => (comSenha = !comSenha)}>Entrar com e-mail e senha</button>
        <a href="https://github.com/igorpardinho/TicketTracker">Código no GitHub</a>
      </p>
      {#if comSenha}<FormularioDeEntrada />{/if}
    </div>
  </Folha>
</main>

<style>
  main {
    max-width: 600px;
    margin: 0 auto;
    padding: clamp(28px, 9vh, 100px) 20px 72px;
  }

  h1 {
    color: var(--impresso);
    font-size: 2.2rem;
  }

  p {
    margin: 0;
  }

  .frase {
    max-width: 40ch;
    margin-top: 6px;
    font-size: 1.125rem;
  }

  .aviso,
  .espera {
    color: var(--impresso);
    font-weight: 600;
  }

  .aviso:not(:empty) {
    margin-top: 14px;
  }

  ul {
    display: grid;
    gap: 14px;
    margin: 26px 0 16px;
    padding: 0;
    list-style: none;
  }

  li {
    display: grid;
    grid-template-columns: 250px 1fr;
    gap: 4px 18px;
    align-items: center;
  }

  li :global(button) {
    width: 100%;
  }

  [role="alert"] {
    color: var(--numerador);
    font-weight: 600;
  }

  .rodape {
    margin-top: 20px;
    padding-top: 16px;
    border-top: 1px solid var(--impresso);
    color: var(--impresso);
    font-size: 0.875rem;
  }

  .saidas {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 22px;
    margin-top: 8px;
  }

  .saidas button,
  .saidas a {
    padding: 6px 0;
    border: 0;
    background: none;
    color: var(--carbono);
    font-weight: 600;
    text-decoration: underline;
    text-underline-offset: 3px;
    cursor: pointer;
  }

  @media (max-width: 560px) {
    ul {
      gap: 20px;
    }

    li {
      grid-template-columns: 1fr;
    }
  }
</style>
