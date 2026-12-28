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

// A mais rápida que chega ao lugar sem passar dele: com menos atrito, a folha vai além e volta.
export const MOLA_DA_FOLHA = { rigidez: 0.035, atrito: 0.7, precisao: 0.0008 };
// Quanto da distância que falta a folha pode andar por passo, ao ser solta, e ainda parar no lugar.
const EMBALO_MAXIMO = 0.19;

// O embalo que a folha leva ao ser solta. Um puxão forte perto do fim a faria passar do lugar.
export function embaloAte(destino: 0 | 1, posicao: number, velocidade: number) {
  const limite = (destino - posicao) * EMBALO_MAXIMO;
  return destino === 1 ? Math.min(velocidade, limite) : Math.max(velocidade, limite);
}

const CURVA_MAXIMA = 20;

// Quanto a borda se curva, em pixels, para uma folha que anda `velocidade` pixels por passo.
// Perto do máximo ela cresce cada vez menos, em vez de parar de repente.
export const curvaDaBorda = (velocidade: number) => -CURVA_MAXIMA * Math.tanh(velocidade / 40);
