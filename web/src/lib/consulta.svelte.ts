import type { Falha } from "./api";
import { memoria } from "./memoria";
import { sessao } from "./sessao.svelte";

const INTERVALO_MS = 15_000;

type Guardado<T> = { dados: T; em: Date };

// O que uma consulta com esta chave trouxe por último.
export const lerGuardado = <T>(chave: string) => memoria.ler<Guardado<T>>(chave)?.dados;

// Aplica uma mudança ao que uma tela fechada guardou, para ela reabrir já em dia.
export function mudarGuardado<T>(chave: string, aplicar: (dados: T) => T) {
  const guardado = memoria.ler<Guardado<T>>(chave);
  if (guardado) memoria.guardar(chave, { ...guardado, dados: aplicar(guardado.dados) });
}

type Resultado<T> = { dados: T; falha: null } | { dados: null; falha: Falha };

// Busca dados da API e os mantém em dia enquanto a tela está aberta. Uma falha não apaga o que já veio.
export class Consulta<T> {
  dados = $state.raw<T>();
  falha = $state.raw<Falha | null>(null);
  atualizadaEm = $state.raw<Date>();
  #chave: string;
  #buscar: () => Promise<Resultado<T>>;
  #ativa = false;
  #emCurso: Promise<void> | null = null;
  // Muda a cada consulta, para uma antiga não desfazer a mais nova.
  #vez = 0;
  #pararSeNaoExiste: boolean;

  constructor(chave: string, buscar: () => Promise<Resultado<T>>, { pararSeNaoExiste = false } = {}) {
    this.#chave = chave;
    this.#buscar = buscar;
    this.#pararSeNaoExiste = pararSeNaoExiste;
    const guardado = memoria.ler<Guardado<T>>(chave);
    this.dados = guardado?.dados;
    this.atualizadaEm = guardado?.em;
  }

  // Para usar em `$effect`: devolve a função que para.
  iniciar() {
    const atualizarSeVisivel = () => {
      const desistiu = this.#pararSeNaoExiste && this.falha?.status === 404;
      if (!document.hidden && !desistiu) this.atualizar();
    };
    this.#ativa = true;
    this.atualizar();
    const relogio = setInterval(atualizarSeVisivel, INTERVALO_MS);
    document.addEventListener("visibilitychange", atualizarSeVisivel);
    return () => {
      this.#ativa = false;
      clearInterval(relogio);
      document.removeEventListener("visibilitychange", atualizarSeVisivel);
    };
  }

  // Com uma consulta em curso, espera por ela em vez de fazer outra.
  atualizar() {
    if (!this.#emCurso) {
      const consulta = this.#consultar().finally(() => {
        if (this.#emCurso === consulta) this.#emCurso = null;
      });
      this.#emCurso = consulta;
    }
    return this.#emCurso;
  }

  // Consulta de novo mesmo com outra em curso, que pode ser anterior ao que acabou de mudar.
  refazer() {
    this.#emCurso = null;
    return this.atualizar();
  }

  // Aplica o que a API acabou de confirmar, sem esperar a próxima consulta.
  mudar(aplicar: (dados: T) => T) {
    if (this.dados === undefined) return;
    this.dados = aplicar(this.dados);
    mudarGuardado(this.#chave, aplicar);
    if (this.#ativa) this.refazer();
  }

  async #consultar() {
    const vez = ++this.#vez;
    const { dados, falha } = await this.#buscar();
    // A tela já fechou, e a sessão pode até ser de outra pessoa.
    if (!this.#ativa || vez !== this.#vez) return;
    if (falha?.status === 401) return sessao.venceu();
    this.falha = falha;
    if (falha) return;
    this.dados = dados;
    this.atualizadaEm = new Date();
    memoria.guardar(this.#chave, { dados, em: this.atualizadaEm });
  }
}
