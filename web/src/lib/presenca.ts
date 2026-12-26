const AUSENCIA_MS = 5 * 60_000;

// Diz se há alguém usando a tela. Na demonstração, sem ninguém, as consultas param, para o banco poder dormir.
export class Presenca {
  #agora: () => number;
  #ultima: number;
  #avisar = new Set<() => void>();

  constructor(agora = () => Date.now()) {
    this.#agora = agora;
    this.#ultima = agora();
  }

  ausente() {
    return this.#agora() - this.#ultima >= AUSENCIA_MS;
  }

  agir() {
    const voltou = this.ausente();
    this.#ultima = this.#agora();
    if (voltou) for (const avisar of this.#avisar) avisar();
  }

  // Devolve a função que para de avisar.
  aoVoltar(avisar: () => void) {
    this.#avisar.add(avisar);
    return () => {
      this.#avisar.delete(avisar);
    };
  }
}
