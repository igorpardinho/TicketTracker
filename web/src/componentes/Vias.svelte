<script lang="ts">
  import type { Snippet } from "svelte";
  import { memoria } from "../lib/memoria";
  import { curvaDaBorda, embaloAte, Mola, MOLA_DA_FOLHA, terminoDoArraste } from "../lib/mola";
  import { comMovimento } from "../lib/movimento";
  import { navegacao } from "../lib/navegacao.svelte";
  import Folha from "./Folha.svelte";

  let { semente, nomeDaBranca, anotacoes, branca, amarela }: {
    semente: number;
    nomeDaBranca: string;
    // Quantos comentários só existem na amarela.
    anotacoes: number;
    branca: Snippet;
    // Sem ela, a branca fica sozinha, no centro.
    // Recebe se a branca está coberta por ela, em tela estreita.
    amarela?: Snippet<[boolean]>;
  } = $props();

  const LARGURA = 520;
  // Quanto da amarela aparece quando guardada, e da branca quando coberta em tela estreita.
  const BORDA = 44;
  const BORDA_DA_BRANCA = 34;
  const VAO = 20;
  const CANTO = 16;
  const LEMBRANCA = "via-interna";

  let espaco = $state(0);
  let altura = $state(0);
  const folha = $derived(Math.max(0, Math.min(LARGURA, espaco - BORDA)));
  const largo = $derived(espaco >= folha * 2 + 60);

  let puxada = $state(false);
  // O que está na tela agora: posição de 0 (guardada) a 1 (puxada) e forma das folhas.
  let p = $state(0);
  let curva = $state(0);
  let onda = $state(0);
  let canto = $state(CANTO);
  let movendo = $state(false);

  const molas = {
    p: new Mola(MOLA_DA_FOLHA),
    curva: new Mola({ rigidez: 0.09, atrito: 0.76, precisao: 0.03 }),
    onda: new Mola({ rigidez: 0.12, atrito: 0.84, precisao: 0.03 }),
    canto: new Mola({ rigidez: 0.045, atrito: 0.66, precisao: 0.03, x: CANTO }),
  };

  let arrasto: { x: number; p: number; andou: boolean; quando: number; velocidade: number } | null = null;
  let quadro = 0;
  let antes = 0;
  $effect(() => () => cancelAnimationFrame(quadro));

  // Em tela estreita a amarela cobriria o título ao abrir, então ali ela começa sempre guardada.
  let medida = false;
  $effect(() => {
    if (!espaco || medida) return;
    medida = true;
    if (largo && memoria.ler<boolean>(LEMBRANCA)) {
      puxada = true;
      p = molas.p.x = molas.p.alvo = 1;
    }
  });

  function mostrar() {
    p = molas.p.x;
    curva = molas.curva.x;
    onda = molas.onda.x;
    canto = molas.canto.x;
  }

  function animar(agora: number) {
    const ms = Math.max(1, agora - antes);
    antes = agora;
    const deP = molas.p.x;
    let mexe = arrasto !== null;
    if (!arrasto) mexe = molas.p.avancar(ms);
    // A borda atrasa em relação à folha: quanto mais rápido o puxão, maior a curva.
    const velocidade = ((arrasto ? molas.p.x - p : molas.p.x - deP) * folha * (1000 / 60)) / ms;
    molas.curva.alvo = curvaDaBorda(velocidade);
    for (const mola of [molas.curva, molas.onda, molas.canto]) if (mola.avancar(ms)) mexe = true;
    mostrar();
    movendo = mexe;
    quadro = mexe ? requestAnimationFrame(animar) : 0;
  }

  function acordar() {
    if (!comMovimento()) {
      for (const mola of Object.values(molas)) {
        if (mola !== molas.p || !arrasto) mola.x = mola.alvo;
        mola.v = 0;
      }
      mostrar();
    } else if (!quadro) {
      antes = performance.now();
      quadro = requestAnimationFrame(animar);
    }
  }

  function ir(destino: 0 | 1) {
    puxada = destino === 1;
    memoria.guardar(LEMBRANCA, puxada);
    molas.p.alvo = destino;
    molas.canto.alvo = CANTO;
    acordar();
  }

  // Levanta o canto da branca, para mostrar que há algo embaixo.
  function espiar(sim: boolean) {
    molas.canto.alvo = sim && !puxada && comMovimento() ? CANTO + 34 : CANTO;
    acordar();
  }

  // A cópia da resposta chegou à amarela guardada.
  export function pular() {
    if (puxada || !comMovimento()) return;
    molas.p.v = 0.075;
    acordar();
  }

  // O carimbo bateu na branca.
  export function ondular() {
    if (!comMovimento()) return;
    molas.onda.v += 5;
    acordar();
  }

  type EventoDaAba = PointerEvent & { currentTarget: HTMLButtonElement };

  function pegar(evento: EventoDaAba) {
    if (evento.button !== 0) return;
    evento.currentTarget.setPointerCapture(evento.pointerId);
    arrasto = { x: evento.clientX, p: molas.p.x, andou: false, quando: evento.timeStamp, velocidade: 0 };
  }

  function arrastar(evento: EventoDaAba) {
    if (!arrasto) return;
    const distancia = largo ? evento.clientX - arrasto.x : arrasto.x - evento.clientX;
    if (Math.abs(distancia) > 5) arrasto.andou = true;
    if (!arrasto.andou) return;
    // Em tela larga as duas folhas se afastam, então a amarela anda metade da largura.
    const nova = Math.min(1, Math.max(0, arrasto.p + distancia / (largo ? folha / 2 : folha)));
    const ms = Math.max(1, evento.timeStamp - arrasto.quando);
    arrasto.velocidade = ((nova - molas.p.x) * (1000 / 60)) / ms;
    arrasto.quando = evento.timeStamp;
    molas.p.x = nova;
    acordar();
  }

  let arrastou = false;
  function soltar(evento: EventoDaAba) {
    const fim = arrasto;
    arrasto = null;
    if (!fim?.andou) return;
    // O navegador ainda vai mandar o clique deste arraste.
    arrastou = true;
    setTimeout(() => (arrastou = false));
    // Quem parou antes de soltar não deu embalo.
    const velocidade = evento.timeStamp - fim.quando > 80 ? 0 : fim.velocidade;
    const destino = terminoDoArraste(molas.p.x, velocidade);
    molas.p.v = embaloAte(destino, molas.p.x, velocidade);
    ir(destino);
  }

  // Guardada, a amarela fica um pouco torta. Em uma folha longa, o mesmo ângulo esconderia a borda dela.
  const torta = $derived(Math.min(0.5, (8 / Math.max(1, altura)) * (180 / Math.PI)));
  const entre = (a: number, b: number) => a + (b - a) * p;
  const lugar = $derived(
    largo
      ? {
          bloco: `translateX(${entre(-BORDA / 2, -(folha + VAO) / 2)}px)`,
          branca: undefined,
          amarela: `translateX(${entre(BORDA, folha + VAO)}px) rotate(${entre(torta, 0)}deg)`,
        }
      : {
          bloco: undefined,
          branca: `translateX(${entre(0, -(folha - BORDA_DA_BRANCA))}px)`,
          amarela: `translateX(${BORDA}px)`,
        },
  );
  const brancaCoberta = $derived(puxada && !largo);
  const contagem = $derived(anotacoes === 0 ? "" : `, ${anotacoes} ${anotacoes === 1 ? "anotação" : "anotações"}`);
</script>

<div class="palco" bind:clientWidth={espaco}>
  <div
    class={["bloco", { duas: amarela, movendo }]}
    style:--folha="{folha}px"
    style:width={amarela ? `${largo ? folha : folha + BORDA}px` : undefined}
    style:transform={amarela && lugar.bloco}
  >
    <section
      class="branca"
      aria-label={nomeDaBranca}
      style:transform={amarela && lugar.branca}
      style:view-transition-name={navegacao.emTransicao === null ? undefined : "ficha"}
    >
      <Folha {semente} {canto} {onda} curva={curva * -0.45}>
        <div inert={brancaCoberta}>{@render branca()}</div>
      </Folha>
      {#if brancaCoberta}
        <!-- Atalho para o mouse e o dedo; pelo teclado, a aba faz o mesmo. -->
        <button class="borda" type="button" tabindex="-1" aria-hidden="true" onclick={() => ir(0)}></button>
      {/if}
    </section>
    {#if amarela}
      <section
        class={["amarela", { chegando: navegacao.emTransicao !== null }]}
        aria-label="Via interna"
        style:transform={lugar.amarela}
        bind:offsetHeight={altura}
      >
        <Folha cor="amarela" semente={semente + 1} {curva} onda={onda * 0.5} recorte={300}>
          <div class="miolo" inert={!puxada}>{@render amarela(brancaCoberta)}</div>
        </Folha>
        <button
          class="aba"
          type="button"
          aria-expanded={puxada}
          onpointerenter={(evento) => evento.pointerType === "mouse" && espiar(true)}
          onpointerleave={() => espiar(false)}
          onfocus={(evento) => evento.currentTarget.matches(":focus-visible") && espiar(true)}
          onblur={() => espiar(false)}
          onpointerdown={pegar}
          onpointermove={arrastar}
          onpointerup={soltar}
          onpointercancel={soltar}
          onclick={() => !arrastou && ir(puxada ? 0 : 1)}
        >
          <span>{puxada ? "Guardar a via interna" : `Puxar a via interna${contagem}`}</span>
        </button>
      </section>
    {/if}
  </div>
</div>

<style>
  .bloco {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    max-width: 560px;
    margin: 0 auto;
  }

  .duas {
    grid-template-columns: var(--folha);
    max-width: none;
    /* Altura para o texto da aba caber mesmo com o chamado ainda vazio. */
    min-height: 620px;
  }

  section {
    position: relative;
    display: grid;
    grid-area: 1 / 1;
    grid-template-columns: minmax(0, 1fr);
    min-width: 0;
  }

  .branca {
    z-index: 2;
  }

  .amarela {
    z-index: 1;
    transform-origin: 100% 0;
    transition: opacity 0.15s;
  }

  /* Enquanto a branca cresce a partir da fila, a amarela não aparece por baixo. */
  .chegando {
    opacity: 0;
  }

  .movendo,
  .movendo section {
    will-change: transform;
  }

  /* O texto não passa por baixo da aba. */
  .miolo {
    padding-right: 30px;
  }

  .aba {
    position: absolute;
    inset: 0 0 0 auto;
    display: flex;
    align-items: flex-start;
    justify-content: center;
    width: 44px;
    border: 0;
    padding: 330px 0 24px;
    background: none;
    color: var(--tinta-da-bancada);
    font-size: 0.95rem;
    font-weight: 600;
    cursor: grab;
    touch-action: pan-y;
    user-select: none;
  }

  .aba:active {
    cursor: grabbing;
  }

  .aba:focus-visible {
    outline-offset: -4px;
  }

  /* Em uma conversa longa, o texto acompanha a rolagem. */
  .aba span {
    position: sticky;
    top: 120px;
    writing-mode: vertical-rl;
    white-space: nowrap;
  }

  .borda {
    position: absolute;
    inset: 0 0 0 auto;
    width: 34px;
    border: 0;
    background: none;
    cursor: pointer;
  }

  @media (max-width: 560px) {
    .palco {
      margin-inline: -12px;
    }
  }
</style>
