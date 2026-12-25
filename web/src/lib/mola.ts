const PASSO_MS = 1000 / 60;
// Depois de uma pausa, como a aba oculta, o movimento continua de onde estava em vez de saltar.
const QUADRO_MAXIMO_MS = 100;

// Mola com atrito. Calcula sempre em passos de 1/60 s, para durar o mesmo em qualquer tela.
export class Mola {
  // Por passo de 1/60 s.
  v = 0;
  alvo: number;
  #x: number;
  #anterior: number;
  #sobra = 0;
  #rigidez: number;
  #atrito: number;
  #precisao: number;

  constructor({ rigidez, atrito, precisao, x = 0 }: { rigidez: number; atrito: number; precisao: number; x?: number }) {
    this.#rigidez = rigidez;
    this.#atrito = atrito;
    this.#precisao = precisao;
    this.#x = this.#anterior = this.alvo = x;
  }

  // Entre dois passos, a posição é proporcional ao tempo que sobrou.
  get x() {
    return this.#anterior + (this.#x - this.#anterior) * (this.#sobra / PASSO_MS);
  }

  set x(valor: number) {
    this.#x = this.#anterior = valor;
    this.#sobra = 0;
  }

  // Avança o tempo e diz se ainda há movimento.
  avancar(ms: number) {
    this.#sobra += Math.min(ms, QUADRO_MAXIMO_MS);
    while (this.#sobra >= PASSO_MS) {
      this.#sobra -= PASSO_MS;
      this.#anterior = this.#x;
      this.v = (this.v + (this.alvo - this.#x) * this.#rigidez) * this.#atrito;
      this.#x += this.v;
    }
    if (Math.abs(this.v) + Math.abs(this.alvo - this.#x) > this.#precisao) return true;
    this.x = this.alvo;
    this.v = 0;
    return false;
  }
}

// Onde a folha termina ao ser solta: 1 puxada, 0 guardada. O embalo conta tanto quanto a posição.
export const terminoDoArraste = (posicao: number, velocidade: number): 0 | 1 => (posicao + velocidade * 8 > 0.5 ? 1 : 0);
