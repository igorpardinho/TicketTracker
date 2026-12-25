import { SvelteMap } from "svelte/reactivity";

export type Via = "branca" | "amarela";

type Rascunho = {
  texto: string;
  // O envio continua mesmo que a pessoa saia da ficha; ao voltar, ela o encontra aqui.
  enviando: boolean;
  erro: string | null;
};

const VAZIO: Rascunho = { texto: "", enviando: false, erro: null };

const chaveDe = (usuarioId: number, chamadoId: number, via: Via) => `${usuarioId}/${chamadoId}/${via}`;

// Textos ainda não enviados. Levam o dono na chave: sobrevivem à sessão vencida, mas outra pessoa não os vê.
class Rascunhos {
  #todos = new SvelteMap<string, Rascunho>();

  ler(usuarioId: number, chamadoId: number, via: Via) {
    return this.#todos.get(chaveDe(usuarioId, chamadoId, via)) ?? VAZIO;
  }

  escrever(usuarioId: number, chamadoId: number, via: Via, texto: string) {
    const chave = chaveDe(usuarioId, chamadoId, via);
    if (texto) this.#todos.set(chave, { ...this.ler(usuarioId, chamadoId, via), texto });
    else this.#todos.delete(chave);
  }

  comecarEnvio(usuarioId: number, chamadoId: number, via: Via) {
    const { texto } = this.ler(usuarioId, chamadoId, via);
    this.#todos.set(chaveDe(usuarioId, chamadoId, via), { texto, enviando: true, erro: null });
  }

  // Nos dois finais de um envio, se ele não está mais aqui, a pessoa saiu da conta no meio dele.
  entregue(usuarioId: number, chamadoId: number, via: Via) {
    if (this.ler(usuarioId, chamadoId, via).enviando) this.#todos.delete(chaveDe(usuarioId, chamadoId, via));
  }

  falhou(usuarioId: number, chamadoId: number, via: Via, erro: string | null) {
    const rascunho = this.ler(usuarioId, chamadoId, via);
    if (rascunho.enviando) this.#todos.set(chaveDe(usuarioId, chamadoId, via), { ...rascunho, enviando: false, erro });
  }

  apagarTudo() {
    this.#todos.clear();
  }
}

export const rascunhos = new Rascunhos();
