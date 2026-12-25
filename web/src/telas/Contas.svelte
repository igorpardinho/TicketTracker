<script lang="ts">
  import { tick } from "svelte";
  import Aviso from "../componentes/Aviso.svelte";
  import BotaoCaneta from "../componentes/BotaoCaneta.svelte";
  import Campo from "../componentes/Campo.svelte";
  import Conta, { type Painel } from "../componentes/Conta.svelte";
  import Folha from "../componentes/Folha.svelte";
  import { avisoDeLimite } from "../lib/abertura";
  import { api, pedir } from "../lib/api";
  import { Consulta, lerGuardado } from "../lib/consulta.svelte";
  import { errosDaConta, LIMITES_DA_CONTA, PERFIS, type NovaConta } from "../lib/contas";
  import { focoContinuaEm } from "../lib/foco";
  import type { Usuario } from "../lib/rotas";
  import { sessao } from "../lib/sessao.svelte";

  let { usuario }: { usuario: Usuario } = $props();

  const consulta = new Consulta("contas", () => pedir(api.usuarios.get()));
  $effect(() => consulta.iniciar());

  // Só um painel fica aberto por vez, em toda a lista.
  let aberto = $state.raw<{ id: number; painel: Painel } | null>(null);

  const trocarNaLista = (conta: Usuario) =>
    consulta.mudar((lista) => lista.map((c) => (c.id === conta.id ? conta : c)));

  // O cadastro, com a senha, fica só aqui e some com a tela.
  const VAZIA: NovaConta = { nome: "", email: "", perfil: "solicitante", senha: "" };
  const SEM_ERROS = { nome: "", email: "", senha: "" };
  let nova = $state.raw(VAZIA);
  let erros = $state.raw(SEM_ERROS);
  let mostrar = $state(false);
  let enviando = $state(false);
  let erro = $state<string | null>(null);
  let criada = $state<string | null>(null);

  let formulario = $state<HTMLFormElement>();
  let campoNome = $state<Campo>();
  let campoEmail = $state<Campo>();
  let campoSenha = $state<Campo>();
  const idDoPerfil = $props.id();

  function mudar(parte: Partial<NovaConta>) {
    for (const campo of Object.keys(parte)) erros = { ...erros, [campo]: "" };
    nova = { ...nova, ...parte };
  }

  // Diz se há algum erro, e nesse caso leva ao primeiro.
  function marcar(novos: typeof SEM_ERROS) {
    erros = novos;
    const campo = novos.nome ? campoNome : novos.email ? campoEmail : novos.senha ? campoSenha : undefined;
    if (focoContinuaEm(formulario)) campo?.focar();
    return campo !== undefined;
  }

  const acharPorEmail = (lista: Usuario[] | undefined, email: string) =>
    lista?.find((c) => c.email.toLowerCase() === email.toLowerCase());

  async function cadastrar(evento: SubmitEvent) {
    evento.preventDefault();
    if (enviando) return;
    erro = criada = null;
    if (marcar(errosDaConta(nova))) return;

    const enviada = { ...nova, nome: nova.nome.trim(), email: nova.email.trim() };
    // Só dá para dizer que uma conta é nova sabendo o que havia antes.
    const eraNova = consulta.dados !== undefined && !acharPorEmail(consulta.dados, enviada.email);
    enviando = true;
    const { dados, falha } = await pedir(api.usuarios.post(enviada));
    if (falha?.status === 401) return sessao.venceu();
    let conta = dados ?? undefined;
    // Sem resposta, a conta pode ter sido criada: procura por ela antes de falar em erro.
    if (falha?.status === 0 && eraNova && (await consulta.refazer())) {
      conta = acharPorEmail(lerGuardado<Usuario[]>("contas"), enviada.email);
    }
    enviando = false;
    if (conta) return concluir(conta);
    if (!falha) return;
    // O 409 é sempre do e-mail repetido.
    if (falha.status !== 409) erro = falha.texto;
    await tick();
    const recusado = (campo: string) => (falha.campos.includes(campo) ? "Confira este campo" : "");
    marcar({
      nome: recusado("nome"),
      email: falha.status === 409 ? falha.texto : recusado("email"),
      senha: recusado("senha"),
    });
  }

  async function concluir(conta: Usuario) {
    consulta.mudar((lista) => [...lista.filter((c) => c.id !== conta.id), conta]);
    nova = VAZIA;
    mostrar = false;
    criada = conta.nome;
    await tick();
    if (focoContinuaEm(formulario)) campoNome?.focar();
  }
</script>

<div class="contas">
  <Folha>
    <h1 tabindex="-1">Contas</h1>
    <Aviso {consulta} />
    {#if consulta.dados}
      <ul aria-label="Contas">
        {#each consulta.dados as conta (conta.id)}
          <Conta
            {conta}
            propria={conta.id === usuario.id}
            aberto={aberto?.id === conta.id ? aberto.painel : null}
            aoAbrir={(painel) => (aberto = painel && { id: conta.id, painel })}
            aoMudar={trocarNaLista}
            aoConferir={() => consulta.refazer()}
          />
        {/each}
      </ul>
    {/if}
  </Folha>

  <Folha semente={29}>
    <h2>Cadastrar conta</h2>
    <form onsubmit={cadastrar} novalidate bind:this={formulario}>
      <Campo
        rotulo="Nome"
        valor={nova.nome}
        maximo={LIMITES_DA_CONTA.nome}
        erro={erros.nome}
        dica={avisoDeLimite(nova.nome, LIMITES_DA_CONTA.nome)}
        travado={enviando}
        aoMudar={(nome) => mudar({ nome })}
        bind:this={campoNome}
      />
      <Campo
        rotulo="E-mail"
        valor={nova.email}
        maximo={LIMITES_DA_CONTA.email}
        erro={erros.email}
        dica={avisoDeLimite(nova.email, LIMITES_DA_CONTA.email)}
        travado={enviando}
        tipo="email"
        aoMudar={(email) => mudar({ email })}
        bind:this={campoEmail}
      />
      <label class="perfil" for={idDoPerfil}>Perfil</label>
      <select
        id={idDoPerfil}
        value={nova.perfil}
        disabled={enviando}
        onchange={(evento) => {
          const perfil = PERFIS[evento.currentTarget.selectedIndex]?.valor;
          if (perfil) mudar({ perfil });
        }}
      >
        {#each PERFIS as { valor, texto } (valor)}
          <option value={valor}>{texto}</option>
        {/each}
      </select>
      <Campo
        rotulo="Senha"
        valor={nova.senha}
        maximo={LIMITES_DA_CONTA.senha}
        erro={erros.senha}
        dica={avisoDeLimite(nova.senha, LIMITES_DA_CONTA.senha)}
        travado={enviando}
        tipo={mostrar ? "text" : "password"}
        autocompletar="new-password"
        aoMudar={(senha) => mudar({ senha })}
        bind:this={campoSenha}
      />
      <label class="mostrar"><input type="checkbox" bind:checked={mostrar} /> Mostrar senha</label>
      {#if erro}<p role="alert">{erro}</p>{/if}
      <BotaoCaneta tipo="submit" ocupado={enviando}>Cadastrar</BotaoCaneta>
      <p class="criada" role="status">{criada ? `Conta de ${criada} criada.` : ""}</p>
    </form>
  </Folha>
</div>

<style>
  .contas {
    display: grid;
    gap: 32px;
    max-width: 520px;
    margin: 0 auto;
  }

  @media (min-width: 1000px) {
    .contas {
      grid-template-columns: minmax(0, 1fr) 380px;
      align-items: start;
      max-width: 960px;
    }
  }

  h1,
  h2 {
    margin-bottom: 14px;
    color: var(--impresso);
    font-size: 1.6rem;
  }

  h2 {
    font-size: 1.35rem;
  }

  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .perfil {
    display: block;
    color: var(--impresso);
    font-size: 0.875rem;
  }

  select {
    width: 100%;
    margin-bottom: 14px;
    padding: 4px;
    border: 0;
    border-bottom: 1px solid var(--impresso);
    border-radius: 0;
    background: var(--branca);
    color: var(--carbono);
    font: inherit;
    font-weight: 500;
  }

  .mostrar {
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

  [role="alert"] {
    margin: 0 0 14px;
    color: var(--numerador);
    font-weight: 600;
  }

  .criada {
    margin: 0;
    color: var(--impresso);
    font-weight: 600;
  }

  .criada:not(:empty) {
    margin-top: 14px;
  }
</style>
