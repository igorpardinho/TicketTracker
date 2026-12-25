<script lang="ts">
  import { onDestroy, tick } from "svelte";
  import BotaoCaneta from "../componentes/BotaoCaneta.svelte";
  import Campo from "../componentes/Campo.svelte";
  import Folha from "../componentes/Folha.svelte";
  import { acharRecemAberto, avisoDeLimite, LIMITES, type Pedido } from "../lib/abertura";
  import { api, pedir, type Falha } from "../lib/api";
  import { Consulta, lerGuardado } from "../lib/consulta.svelte";
  import type { Chamado } from "../lib/fila";
  import { memoria } from "../lib/memoria";
  import { navegacao } from "../lib/navegacao.svelte";
  import { aberturas } from "../lib/rascunhos";
  import type { Usuario } from "../lib/rotas";
  import { sessao } from "../lib/sessao.svelte";

  const NAO_CONFIRMOU =
    "O servidor não confirmou o envio. Veja em Meus chamados se ele chegou antes de enviar de novo";

  let { usuario }: { usuario: Usuario } = $props();

  // A lista de antes do envio permite reconhecer um chamado gravado cuja confirmação se perdeu.
  const consulta = new Consulta("chamados", () => pedir(api.chamados.get()));
  $effect(() => consulta.iniciar());

  // A tela é recriada quando a pessoa muda.
  // svelte-ignore state_referenced_locally
  const chave = String(usuario.id);
  const { conteudo: pedido, enviando, erro } = $derived(aberturas.ler(chave));

  const SEM_ERROS = { titulo: "", descricao: "" };
  let erros = $state.raw(SEM_ERROS);
  let titulo = $state<Campo>();
  let descricao = $state<Campo>();

  let aberta = true;
  onDestroy(() => (aberta = false));

  function mudar(parte: Partial<Pedido>) {
    for (const campo of Object.keys(parte)) erros = { ...erros, [campo]: "" };
    aberturas.escrever(chave, { ...pedido, ...parte });
  }

  // Diz se há algum erro, e nesse caso leva ao primeiro.
  function marcar(novos: typeof SEM_ERROS) {
    erros = novos;
    if (novos.titulo) titulo?.focar();
    else if (novos.descricao) descricao?.focar();
    return novos.titulo !== "" || novos.descricao !== "";
  }

  // Sem resposta, o chamado pode ter sido gravado: procura por ele antes de falar em erro.
  async function conferir(enviado: Pedido, antes: Chamado[] | undefined, falha: Falha) {
    const emDia = await consulta.refazer();
    const achado = emDia ? acharRecemAberto(antes, lerGuardado<Chamado[]>("chamados") ?? [], enviado) : undefined;
    return achado ?? (emDia && antes ? falha.texto : NAO_CONFIRMOU);
  }

  async function enviar(evento: SubmitEvent) {
    evento.preventDefault();
    if (enviando) return;
    const faltando = {
      titulo: pedido.titulo.trim() ? "" : "Escreva o problema",
      descricao: pedido.descricao.trim() ? "" : "Escreva a descrição",
    };
    if (marcar(faltando)) return;

    const enviado = pedido;
    const antes = consulta.dados;
    aberturas.comecarEnvio(chave);
    const { dados, falha } = await pedir(api.chamados.post(enviado));
    if (falha?.status === 401) {
      // A tela de login já explica.
      aberturas.falhou(chave, null);
      return sessao.venceu();
    }
    const resultado = dados ?? (falha.status === 0 ? await conferir(enviado, antes, falha) : falha.texto);
    if (typeof resultado === "string") {
      aberturas.falhou(chave, resultado);
      await tick();
      marcar({
        titulo: falha?.campos.includes("titulo") ? "Confira este campo" : "",
        descricao: falha?.campos.includes("descricao") ? "Confira este campo" : "",
      });
      return;
    }
    concluir(resultado);
  }

  function concluir(chamado: Chamado) {
    aberturas.entregue(chave);
    consulta.mudar((lista) => [chamado, ...lista.filter((c) => c.id !== chamado.id)]);
    // Quem já foi para outra tela fica nela.
    if (!aberta) return;
    memoria.guardar("canhotos/novo", chamado.id);
    navegacao.ir("/canhotos", { chamado: chamado.id });
  }
</script>

<div class="bloco">
  <Folha>
    <h1 tabindex="-1">Abrir chamado</h1>
    <form onsubmit={enviar} novalidate>
      <Campo
        rotulo="Problema"
        valor={pedido.titulo}
        maximo={LIMITES.titulo}
        erro={erros.titulo}
        dica={avisoDeLimite(pedido.titulo, LIMITES.titulo)}
        travado={enviando}
        aoMudar={(titulo) => mudar({ titulo })}
        bind:this={titulo}
      />
      <Campo
        rotulo="Descrição"
        valor={pedido.descricao}
        maximo={LIMITES.descricao}
        erro={erros.descricao}
        dica={avisoDeLimite(pedido.descricao, LIMITES.descricao)}
        travado={enviando}
        linhas
        aoMudar={(descricao) => mudar({ descricao })}
        bind:this={descricao}
      />
      {#if erro}<p role="alert">{erro}</p>{/if}
      <BotaoCaneta tipo="submit" ocupado={enviando}>Abrir chamado</BotaoCaneta>
    </form>
  </Folha>
</div>

<style>
  .bloco {
    max-width: 520px;
    margin: 0 auto;
  }

  h1 {
    color: var(--impresso);
    font-size: 1.6rem;
  }

  form {
    margin-top: 18px;
  }

  p {
    margin: 0 0 14px;
    color: var(--numerador);
    font-weight: 600;
  }
</style>
