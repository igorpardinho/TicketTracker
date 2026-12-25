export type Via = "branca" | "amarela";

// Textos ainda não enviados. Levam o dono na chave: sobrevivem à sessão vencida, mas outra pessoa não os vê.
class Rascunhos {
  #textos = new Map<string, string>();

  ler(usuarioId: number, chamadoId: number, via: Via) {
    return this.#textos.get(`${usuarioId}/${chamadoId}/${via}`) ?? "";
  }

  guardar(usuarioId: number, chamadoId: number, via: Via, texto: string) {
    const chave = `${usuarioId}/${chamadoId}/${via}`;
    if (texto) this.#textos.set(chave, texto);
    else this.#textos.delete(chave);
  }

  apagarTudo() {
    this.#textos.clear();
  }
}

export const rascunhos = new Rascunhos();
