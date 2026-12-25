import type { Falha } from "./api";
import { memoria } from "./memoria";
import { sessao } from "./sessao.svelte";

const INTERVALO_MS = 15_000;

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
  #pararSeNaoExiste: boolean;

  constructor(chave: string, buscar: () => Promise<Resultado<T>>, { pararSeNaoExiste = false } = {}) {
    this.#chave = chave;
    this.#buscar = buscar;
    this.#pararSeNaoExiste = pararSeNaoExiste;
    const guardado = memoria.ler<{ dados: T; em: Date }>(chave);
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
    this.#emCurso ??= this.#consultar().finally(() => (this.#emCurso = null));
    return this.#emCurso;
  }

  async #consultar() {
    const { dados, falha } = await this.#buscar();
    // A tela já fechou, e a sessão pode até ser de outra pessoa.
    if (!this.#ativa) return;
    if (falha?.status === 401) return sessao.venceu();
    this.falha = falha;
    if (falha) return;
    this.dados = dados;
    this.atualizadaEm = new Date();
    memoria.guardar(this.#chave, { dados, em: this.atualizadaEm });
  }
}
