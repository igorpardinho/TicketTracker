<script lang="ts">
  import { onDestroy, tick, untrack } from "svelte";
  import BotaoCaneta from "../componentes/BotaoCaneta.svelte";
  import Canhoto from "../componentes/Canhoto.svelte";
  import Campo from "../componentes/Campo.svelte";
  import Folha from "../componentes/Folha.svelte";
  import { acharRecemAberto, avisoDeLimite, LIMITES, type Pedido } from "../lib/abertura";
  import { api, pedir } from "../lib/api";
  import { Consulta, lerGuardado } from "../lib/consulta.svelte";
  import type { Chamado } from "../lib/fila";
  import { numero } from "../lib/formato";
  import { memoria } from "../lib/memoria";
  import { comMovimento } from "../lib/movimento";
  import { navegacao, seguirLink } from "../lib/navegacao.svelte";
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
  const { conteudo, enviando, erro } = $derived(aberturas.ler(chave));

  // O chamado confirmado, enquanto o canhoto dele se destaca. Até a tela trocar, o formulário fica como estava.
  let solto = $state.raw<Chamado | null>(null);
  let enviado = $state.raw<Pedido | null>(null);
  const pedido = $derived(enviado ?? conteudo);
  const ocupado = $derived(enviando || solto !== null);
  let canhoto = $state<HTMLElement>();
  let voando = $state(false);

  const SEM_ERROS = { titulo: "", descricao: "" };
  let erros = $state.raw(SEM_ERROS);
  let titulo = $state<Campo>();
  let descricao = $state<Campo>();

  let aberta = true;
  onDestroy(() => (aberta = false));

  // Um envio sem confirmação: o texto e a lista de antes dele, para reconhecer o chamado quando a rede voltar.
  type Pendente = { texto: Pedido; antes: Chamado[] | undefined };
  const PENDENTE = "abrir/pendente";
  const NOVO = "canhotos/novo";
  // A pessoa pode ter mudado durante um envio.
  const guardar = (nome: string, valor: unknown) => {
    if (String(memoria.dono) === chave) memoria.guardar(nome, valor);
  };

  // O número de um chamado aberto sem que esta tela levasse a pessoa até o canhoto dele.
  let aviso = $state<number>();

  function acharPendente(lista: Chamado[]) {
    const pendente = memoria.ler<Pendente>(PENDENTE);
    const achado = pendente && acharRecemAberto(pendente.antes, lista, pendente.texto);
    if (!achado) return undefined;
    memoria.apagar(PENDENTE);
    // Se a pessoa já mudou o texto, ele continua no formulário.
    const igual = pedido.titulo === pendente.texto.titulo && pedido.descricao === pendente.texto.descricao;
    return { achado, igual };
  }

  // A lista voltou a chegar: o chamado sem confirmação pode estar nela.
  $effect(() => {
    const lista = consulta.dados;
    if (ocupado || !lista) return;
    untrack(() => {
      const pendente = acharPendente(lista);
      if (!pendente) return;
      aviso = pendente.achado.id;
      if (pendente.igual) aberturas.escrever(chave, SEM_ERROS);
    });
  });

  // Um envio feito antes de a pessoa sair e voltar a esta tela terminou.
  $effect(() => {
    if (ocupado) return;
    const novo = memoria.ler<number>(NOVO);
    if (!novo) return;
    memoria.apagar(NOVO);
    aviso = novo;
  });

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

  // Procura na lista atual o chamado sem confirmação. Devolve null se não deu para consultar.
  async function conferir() {
    if (!(await consulta.refazer())) return null;
    return { pendente: acharPendente(lerGuardado<Chamado[]>("chamados") ?? []) };
  }

  async function enviar(evento: SubmitEvent) {
    evento.preventDefault();
    if (ocupado) return;
    const faltando = {
      titulo: pedido.titulo.trim() ? "" : "Escreva o problema",
      descricao: pedido.descricao.trim() ? "" : "Escreva a descrição",
    };
    if (marcar(faltando)) return;

    const texto = pedido;
    aviso = undefined;
    aberturas.comecarEnvio(chave);
    // O envio anterior pode ter chegado: só abre outro depois de conferir.
    if (memoria.ler<Pendente>(PENDENTE)?.antes) {
      const conferido = await conferir();
      if (!conferido) return aberturas.falhou(chave, NAO_CONFIRMOU);
      if (conferido.pendente?.igual) return concluir(conferido.pendente.achado, texto);
      if (conferido.pendente) {
        aviso = conferido.pendente.achado.id;
        return aberturas.falhou(chave, null);
      }
    }
    const antes = consulta.dados;
    const { dados, falha } = await pedir(api.chamados.post(texto));
    if (falha?.status === 401) {
      // A tela de login já explica.
      aberturas.falhou(chave, null);
      return sessao.venceu();
    }
    if (falha?.status === 0) {
      // Sem resposta, o chamado pode ter sido gravado: procura por ele antes de falar em erro.
      guardar(PENDENTE, { texto, antes } satisfies Pendente);
      const achado = (await conferir())?.pendente?.achado;
      if (achado) return concluir(achado, texto);
      return aberturas.falhou(chave, NAO_CONFIRMOU);
    }
    if (falha) {
      aberturas.falhou(chave, falha.texto);
      await tick();
      marcar({
        titulo: falha.campos.includes("titulo") ? "Confira este campo" : "",
        descricao: falha.campos.includes("descricao") ? "Confira este campo" : "",
      });
      return;
    }
    concluir(dados, texto);
  }

  async function concluir(chamado: Chamado, texto: Pedido) {
    enviado = texto;
    solto = chamado;
    guardar(PENDENTE, undefined);
    // A próxima tela que falar disso, a pilha ou esta reaberta, encontra o número aqui.
    guardar(NOVO, chamado.id);
    aberturas.entregue(chave);
    consulta.mudar((lista) => [chamado, ...lista.filter((c) => c.id !== chamado.id)]);
    if (aberta) await destacar();
    // Quem já foi para outra tela fica nela.
    if (!aberta) return;
    navegacao.ir("/canhotos", { chamado: chamado.id });
  }

  // Solta o canhoto pelo picote, girando por um dos cantos. Fora da vista, não há o que mostrar.
  async function destacar() {
    await tick();
    if (!canhoto || !comMovimento()) return;
    const { top, bottom } = canhoto.getBoundingClientRect();
    if (top >= innerHeight || bottom <= 0) return;
    voando = true;
    const solta = canhoto.animate(
      { transform: ["none", "translateY(26px) rotate(3deg)"] },
      { duration: 320, easing: "cubic-bezier(0.3, 0.1, 0.2, 1)", fill: "forwards" },
    );
    // Uma animação cancelada rejeita, e a tela troca do mesmo jeito.
    await solta.finished.catch(() => {});
  }
</script>

<div class="bloco">
  <Folha canto={0}>
    <h1 tabindex="-1">Abrir chamado</h1>
    <form onsubmit={enviar} novalidate>
      <Campo
        rotulo="Problema"
        valor={pedido.titulo}
        maximo={LIMITES.titulo}
        erro={erros.titulo}
        dica={avisoDeLimite(pedido.titulo, LIMITES.titulo)}
        travado={ocupado}
        aoMudar={(titulo) => mudar({ titulo })}
        bind:this={titulo}
      />
      <Campo
        rotulo="Descrição"
        valor={pedido.descricao}
        maximo={LIMITES.descricao}
        erro={erros.descricao}
        dica={avisoDeLimite(pedido.descricao, LIMITES.descricao)}
        travado={ocupado}
        linhas
        aoMudar={(descricao) => mudar({ descricao })}
        bind:this={descricao}
      />
      {#if erro && !aviso}<p role="alert">{erro}</p>{/if}
      <div role="status">
        {#if aviso}
          <p class="aberto">
            Chamado nº {numero(aviso)} aberto.
            <a href="/canhotos" onclick={seguirLink}>Ver em Meus chamados</a>
          </p>
        {/if}
      </div>
      <BotaoCaneta tipo="submit" {ocupado}>Abrir chamado</BotaoCaneta>
    </form>
  </Folha>
  <div
    class="canhoto"
    aria-hidden="true"
    style:view-transition-name={voando && navegacao.emTransicao !== null ? "ficha" : undefined}
    bind:this={canhoto}
  >
    <Canhoto chamado={solto} />
  </div>
</div>

<style>
  .bloco {
    max-width: 520px;
    margin: 0 auto;
  }

  .canhoto {
    position: relative;
    transform-origin: 0 0;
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

  .aberto,
  .aberto a {
    color: var(--impresso);
  }
</style>
