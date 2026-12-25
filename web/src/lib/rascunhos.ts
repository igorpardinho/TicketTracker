import { SvelteMap } from "svelte/reactivity";
import type { Pedido } from "./abertura";
import { novaChave } from "./envio";

export type Via = "branca" | "amarela";

type Rascunho<T> = {
  conteudo: T;
  // O envio continua mesmo que a pessoa saia da tela; ao voltar, ela o encontra aqui.
  enviando: boolean;
  erro: string | null;
  // Vai em cada tentativa, até a API confirmar: por ela, a API reconhece o que já gravou.
  chave: string | null;
};

// O que ainda não foi enviado. A chave leva o dono: sobrevive à sessão vencida, mas outra pessoa não o vê.
export class Rascunhos<T> {
  #todos = new SvelteMap<string, Rascunho<T>>();
  #vazio: Rascunho<T>;
  #emBranco: (conteudo: T) => boolean;

  constructor(vazio: T, emBranco: (conteudo: T) => boolean) {
    this.#vazio = { conteudo: vazio, enviando: false, erro: null, chave: null };
    this.#emBranco = emBranco;
  }

  ler(chave: string) {
    return this.#todos.get(chave) ?? this.#vazio;
  }

  escrever(chave: string, conteudo: T) {
    if (this.#emBranco(conteudo)) this.#todos.delete(chave);
    else this.#todos.set(chave, { ...this.ler(chave), conteudo });
  }

  // Devolve a chave de idempotência do envio.
  comecarEnvio(chave: string) {
    const { conteudo, chave: anterior } = this.ler(chave);
    const chaveDeEnvio = anterior ?? novaChave();
    this.#todos.set(chave, { conteudo, enviando: true, erro: null, chave: chaveDeEnvio });
    return chaveDeEnvio;
  }

  // O texto anterior já chegou: o próximo envio deste rascunho é outro.
  trocarChave(chave: string) {
    const rascunho = this.#todos.get(chave);
    if (rascunho) this.#todos.set(chave, { ...rascunho, chave: null });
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
