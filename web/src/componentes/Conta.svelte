<script lang="ts" module>
  export type Painel = "desativar" | "senha";
</script>

<script lang="ts">
  import { tick } from "svelte";
  import { avisoDeLimite } from "../lib/abertura";
  import { api, pedir } from "../lib/api";
  import { erroDaSenha, LIMITES_DA_CONTA, PERFIS } from "../lib/contas";
  import { seguirLink } from "../lib/navegacao.svelte";
  import type { Usuario } from "../lib/rotas";
  import { sessao } from "../lib/sessao.svelte";
  import BotaoCaneta from "./BotaoCaneta.svelte";
  import Campo from "./Campo.svelte";

  let { conta, propria, aberto, aoAbrir, aoMudar, aoConferir }: {
    conta: Usuario;
    // A de quem está logado, que não se altera por aqui.
    propria: boolean;
    aberto: Painel | null;
    aoAbrir: (painel: Painel | null) => void;
    aoMudar: (conta: Usuario) => void;
    // Consulta a lista de novo e diz se deu certo.
    aoConferir: () => Promise<boolean>;
  } = $props();

  let senha = $state("");
  let erroNaSenha = $state("");
  let mostrar = $state(false);
  let ocupado = $state(false);
  let erro = $state<string | null>(null);
  let salva = $state(false);

  let linha = $state<HTMLElement>();
  let botaoAtivo = $state<BotaoCaneta>();
  let botaoSenha = $state<BotaoCaneta>();
  let botaoConfirmar = $state<BotaoCaneta>();
  let campoSenha = $state<Campo>();

  // Fechado o painel, de qualquer jeito, a senha digitada some.
  $effect(() => {
    if (aberto === "senha") return;
    senha = erroNaSenha = "";
    mostrar = false;
  });

  // Desativada, por este painel ou por outra pessoa, não há mais o que confirmar.
  $effect(() => {
    if (conta.ativo || aberto !== "desativar") return;
    const focoAqui = linha?.contains(document.activeElement);
    aoAbrir(null);
    if (focoAqui) botaoAtivo?.focar();
  });

  async function abrir(painel: Painel) {
    if (ocupado) return;
    erro = null;
    salva = false;
    aoAbrir(painel);
    await tick();
    if (painel === "senha") campoSenha?.focar();
    else botaoConfirmar?.focar();
  }

  function fechar() {
    if (ocupado || !aberto) return;
    const botao = aberto === "senha" ? botaoSenha : botaoAtivo;
    erro = null;
    aoAbrir(null);
    botao?.focar();
  }

  async function definirAtivo(ativo: boolean) {
    if (ocupado) return;
    erro = null;
    salva = false;
    ocupado = true;
    const { dados, falha } = await pedir(api.usuarios({ id: conta.id }).ativo.patch({ ativo }));
    if (falha?.status === 401) return sessao.venceu();
    if (dados) aoMudar(dados);
    // Sem resposta, a mudança pode ter valido: a lista diz.
    else if (falha.status !== 0 || !(await aoConferir()) || conta.ativo !== ativo) erro = falha.texto;
    ocupado = false;
  }

  async function redefinir(evento: SubmitEvent) {
    evento.preventDefault();
    if (ocupado) return;
    erro = null;
    erroNaSenha = erroDaSenha(senha);
    if (erroNaSenha) return campoSenha?.focar();
    ocupado = true;
    const { falha } = await pedir(api.usuarios({ id: conta.id }).senha.put({ novaSenha: senha }));
    ocupado = false;
    if (falha?.status === 401) return sessao.venceu();
    if (falha) {
      erro = falha.texto;
      return;
    }
    salva = true;
    // A pessoa pode ter aberto outro painel enquanto isso.
    if (aberto === "senha") fechar();
  }
</script>

<svelte:window onkeydown={(evento) => evento.key === "Escape" && fechar()} />

<li bind:this={linha}>
  <div class="dados">
    <span class="nome">{conta.nome}</span>
    {#if propria}<span class="voce">Você</span>{/if}
    <span class="email">{conta.email}</span>
    <span class="perfil">{PERFIS.find((p) => p.valor === conta.perfil)?.texto}</span>
    <span class={{ desativada: !conta.ativo }}>{conta.ativo ? "Ativa" : "Desativada"}</span>
  </div>

  {#if propria}
    <a href="/senha" onclick={seguirLink}>Trocar minha senha</a>
  {:else}
    <div class="acoes">
      <!-- Um botão só, para o foco continuar nele quando a situação muda. -->
      <BotaoCaneta
        nome="{conta.ativo ? 'Desativar' : 'Reativar'} {conta.nome}"
        ocupado={ocupado && aberto === null}
        aoClicar={() => (conta.ativo ? abrir("desativar") : definirAtivo(true))}
        bind:this={botaoAtivo}
      >
        {conta.ativo ? "Desativar" : "Reativar"}
      </BotaoCaneta>
      <BotaoCaneta nome="Redefinir senha de {conta.nome}" aoClicar={() => abrir("senha")} bind:this={botaoSenha}>
        Redefinir senha
      </BotaoCaneta>
    </div>

    {#if aberto === "desativar"}
      <div class="painel">
        <p>{conta.nome} perde o acesso agora: a sessão será desconectada.</p>
        <div class="acoes">
          <BotaoCaneta {ocupado} aoClicar={() => definirAtivo(false)} bind:this={botaoConfirmar}>Confirmar</BotaoCaneta>
          <BotaoCaneta aoClicar={fechar}>Cancelar</BotaoCaneta>
        </div>
      </div>
    {:else if aberto === "senha"}
      <form class="painel" onsubmit={redefinir} novalidate>
        <p>A pessoa será desconectada e precisará da senha nova.</p>
        <Campo
          rotulo="Senha nova"
          valor={senha}
          maximo={LIMITES_DA_CONTA.senha}
          erro={erroNaSenha}
          dica={avisoDeLimite(senha, LIMITES_DA_CONTA.senha)}
          travado={ocupado}
          tipo={mostrar ? "text" : "password"}
          autocompletar="new-password"
          aoMudar={(valor) => {
            senha = valor;
            erroNaSenha = "";
          }}
          bind:this={campoSenha}
        />
        <label><input type="checkbox" bind:checked={mostrar} /> Mostrar senha</label>
        <div class="acoes">
          <BotaoCaneta tipo="submit" {ocupado}>Salvar senha</BotaoCaneta>
          <BotaoCaneta aoClicar={fechar}>Cancelar</BotaoCaneta>
        </div>
      </form>
    {/if}
    {#if erro}<p role="alert">{erro}</p>{/if}
    <p class="salva" role="status">{salva ? `Senha de ${conta.nome} redefinida.` : ""}</p>
  {/if}
</li>

<style>
  li {
    padding: 14px 0;
    border-top: 1px solid var(--impresso);
  }

  .dados {
    display: flex;
    flex-wrap: wrap;
    gap: 0 14px;
    align-items: baseline;
    color: var(--impresso);
  }

  .dados span {
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .nome {
    color: var(--carbono);
    font-size: 1.1rem;
    font-weight: 600;
  }

  .voce {
    font-weight: 700;
  }

  .email {
    flex-basis: 100%;
    color: var(--carbono);
  }

  .desativada {
    color: var(--numerador);
    font-weight: 700;
  }

  a {
    display: inline-block;
    margin-top: 6px;
    color: var(--carbono);
    font-weight: 600;
  }

  .acoes {
    display: flex;
    flex-wrap: wrap;
    gap: 10px 14px;
    margin-top: 10px;
  }

  .painel {
    margin-top: 16px;
    padding-left: 14px;
    border-left: 3px solid var(--impresso);
  }

  p {
    margin: 0 0 10px;
    overflow-wrap: anywhere;
  }

  label {
    display: flex;
    gap: 8px;
    align-items: center;
    width: fit-content;
    color: var(--impresso);
  }

  input {
    width: 18px;
    height: 18px;
    margin: 0;
    accent-color: var(--carbono);
  }

  [role="alert"],
  .salva {
    margin: 10px 0 0;
    font-weight: 600;
  }

  [role="alert"] {
    color: var(--numerador);
  }

  .salva {
    color: var(--impresso);
  }

  .salva:empty {
    margin: 0;
  }
</style>
