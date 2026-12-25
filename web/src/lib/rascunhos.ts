import { SvelteMap } from "svelte/reactivity";
import type { Pedido } from "./abertura";

export type Via = "branca" | "amarela";

type Rascunho<T> = {
  conteudo: T;
  // O envio continua mesmo que a pessoa saia da tela; ao voltar, ela o encontra aqui.
  enviando: boolean;
  erro: string | null;
};

// O que ainda não foi enviado. A chave leva o dono: sobrevive à sessão vencida, mas outra pessoa não o vê.
export class Rascunhos<T> {
  #todos = new SvelteMap<string, Rascunho<T>>();
  #vazio: Rascunho<T>;
  #emBranco: (conteudo: T) => boolean;

  constructor(vazio: T, emBranco: (conteudo: T) => boolean) {
    this.#vazio = { conteudo: vazio, enviando: false, erro: null };
    this.#emBranco = emBranco;
  }

  ler(chave: string) {
    return this.#todos.get(chave) ?? this.#vazio;
  }

  escrever(chave: string, conteudo: T) {
    if (this.#emBranco(conteudo)) this.#todos.delete(chave);
    else this.#todos.set(chave, { ...this.ler(chave), conteudo });
  }

  comecarEnvio(chave: string) {
    this.#todos.set(chave, { conteudo: this.ler(chave).conteudo, enviando: true, erro: null });
  }

  // Nos dois finais de um envio, se ele não está mais aqui, a pessoa saiu da conta no meio dele.
  entregue(chave: string) {
    if (this.ler(chave).enviando) this.#todos.delete(chave);
  }

  falhou(chave: string, erro: string | null) {
    const rascunho = this.ler(chave);
    if (rascunho.enviando) this.#todos.set(chave, { ...rascunho, enviando: false, erro });
  }

  apagarTudo() {
    this.#todos.clear();
  }
}

export const respostas = new Rascunhos("", (texto) => !texto);
export const chaveDaVia = (usuarioId: number, chamadoId: number, via: Via) => `${usuarioId}/${chamadoId}/${via}`;

// Uma por pessoa: a chave é o id dela.
export const aberturas = new Rascunhos<Pedido>(
  { titulo: "", descricao: "" },
  ({ titulo, descricao }) => !titulo && !descricao,
);
