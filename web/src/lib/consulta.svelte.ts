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
  #buscando = false;

  constructor(chave: string, buscar: () => Promise<Resultado<T>>) {
    this.#chave = chave;
    this.#buscar = buscar;
    const guardado = memoria.ler<{ dados: T; em: Date }>(chave);
    this.dados = guardado?.dados;
    this.atualizadaEm = guardado?.em;
  }

  // Para usar em `$effect`: devolve a função que para.
  iniciar() {
    const atualizarSeVisivel = () => {
      // O que não existe não passa a existir: não adianta insistir.
      if (!document.hidden && this.falha?.status !== 404) this.atualizar();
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

  async atualizar() {
    if (this.#buscando) return;
    this.#buscando = true;
    const { dados, falha } = await this.#buscar();
    this.#buscando = false;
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
