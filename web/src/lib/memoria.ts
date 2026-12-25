// Últimos resultados da API, para uma tela reaberta não começar vazia. Só valem para quem os viu.
class Memoria {
  #usuarioId: number | null = null;
  #valores = new Map<string, unknown>();

  get dono() {
    return this.#usuarioId;
  }

  // Avisa de quem é a sessão. Se a pessoa mudou, apaga tudo.
  pertence(usuarioId: number | null) {
    if (usuarioId === this.#usuarioId) return;
    this.#usuarioId = usuarioId;
    this.#valores.clear();
  }

  // Quem lê uma chave é quem a guardou, então o tipo é o mesmo.
  ler<T>(chave: string) {
    return this.#valores.get(chave) as T | undefined;
  }

  guardar(chave: string, valor: unknown) {
    this.#valores.set(chave, valor);
  }

  apagar(chave: string) {
    this.#valores.delete(chave);
  }
}

export const memoria = new Memoria();
