import type { Falha } from "./api";
import { memoria } from "./memoria";
import { presenca } from "./presenca-da-tela";
import { sessao } from "./sessao.svelte";

const INTERVALO_MS = 15_000;

type Guardado<T> = { dados: T; em: Date };

// O que uma consulta com esta chave trouxe por último.
export const lerGuardado = <T>(chave: string) => memoria.ler<Guardado<T>>(chave)?.dados;

// As consultas das telas abertas. Um envio pode terminar depois de a tela dele ter sido fechada e reaberta.
const abertas = new Map<string, Consulta<unknown>>();

// Quem usa uma chave é sempre a mesma tela, então o tipo é o mesmo.
const lerAberta = <T>(chave: string) => abertas.get(chave) as Consulta<T> | undefined;

// Aplica uma mudança ao que foi guardado, para a tela reabrir já em dia, e à tela que estiver aberta.
export function mudarGuardado<T>(chave: string, aplicar: (dados: T) => T) {
  const guardado = memoria.ler<Guardado<T>>(chave);
  if (guardado) memoria.guardar(chave, { ...guardado, dados: aplicar(guardado.dados) });
  const aberta = lerAberta<T>(chave);
  if (!aberta) return;
  if (aberta.dados !== undefined) aberta.dados = aplicar(aberta.dados);
  aberta.refazer();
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
  // De quem era a sessão. O que chegar depois não entra nos dados de outra pessoa.
  #dono = memoria.dono;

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
    abertas.set(this.#chave, this);
    this.atualizar();
    const periodica = () => {
      // Na demonstração, sem ninguém usando, a consulta manteria o banco acordado à toa.
      if (import.meta.env.VITE_DEMONSTRACAO === "true" && presenca().ausente()) return;
      atualizarSeVisivel();
    };
    const relogio = setInterval(periodica, INTERVALO_MS);
    const pararDeEsperar =
      import.meta.env.VITE_DEMONSTRACAO === "true" ? presenca().aoVoltar(atualizarSeVisivel) : undefined;
    document.addEventListener("visibilitychange", atualizarSeVisivel);
    return () => {
      this.#ativa = false;
      if (abertas.get(this.#chave) === this) abertas.delete(this.#chave);
      clearInterval(relogio);
      pararDeEsperar?.();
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
  // Diz se os dados ficaram em dia.
  async refazer() {
    if (memoria.dono !== this.#dono) return false;
    let aberta = lerAberta<T>(this.#chave);
    // Sem tela para atualizar, a próxima começa do zero, e não com o que pode ter mudado.
    if (!aberta) {
      memoria.apagar(this.#chave);
      return false;
    }
    aberta.#emCurso = null;
    aberta.atualizar();
    // Outra consulta pode tomar o lugar desta, ou a tela ser reaberta. Vale a última.
    while (aberta && aberta.#emCurso) {
      await aberta.#emCurso;
      aberta = lerAberta<T>(this.#chave);
    }
    return aberta !== undefined && !aberta.falha;
  }

  // Aplica o que a API acabou de confirmar, sem esperar a próxima consulta.
  mudar(aplicar: (dados: T) => T) {
    if (memoria.dono === this.#dono) mudarGuardado(this.#chave, aplicar);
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
