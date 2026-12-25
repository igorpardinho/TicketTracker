// Desenho das bordas irregulares: papel rasgado e traço de caneta. Só devolve caminhos SVG.

// Gerador simples com semente: a mesma folha tem sempre o mesmo rasgo.
function sorteio(semente: number) {
  return () => ((semente = (semente * 16807) % 2147483647) - 1) / 2147483646;
}

const n = (valor: number) => valor.toFixed(1);

const LARGURA_DO_FURO = 12;
const RAIO_DO_FURO = 3.1;

// Folha destacada de um bloco: meia-lua de cada furo no topo e canto inferior direito dobrado.
export function contornoDaFolha(
  { largura, altura, canto, semente }: { largura: number; altura: number; canto: number; semente: number },
) {
  const sortear = sorteio(semente);
  const furos = Math.max(1, Math.round(largura / LARGURA_DO_FURO));
  const passo = largura / furos;
  const papel = Math.max(0, passo - RAIO_DO_FURO * 2);
  const fibra = () => n((sortear() - 0.75) * 5);

  let d = "M0 0";
  for (let i = 0; i < furos; i++) {
    const x = i * passo;
    d += `L${n(x + papel * 0.3)} ${fibra()}L${n(x + papel * 0.7)} ${fibra()}L${n(x + papel)} 0`;
    d += `A${RAIO_DO_FURO} ${RAIO_DO_FURO} 0 0 0 ${n(x + passo)} 0`;
  }
  d += `L${n(largura)} ${n(altura - canto * 1.25)}L${n(largura - canto)} ${n(altura)}`;
  d += `C${n(largura * 0.7)} ${n(altura + 2)} ${n(largura * 0.3)} ${n(altura - 2)} 0 ${n(altura)}`;
  return `${d}Z`;
}

// O verso do papel que aparece na dobra do canto.
export function dobraDaFolha({ largura: w, altura: h, canto: c }: { largura: number; altura: number; canto: number }) {
  return (
    `M${n(w)} ${n(h - c * 1.25)}Q${n(w - c * 0.55)} ${n(h - c * 1.15)} ${n(w - c * 1.12)} ${n(h - c * 1.2)}` +
    `Q${n(w - c * 0.95)} ${n(h - c * 0.5)} ${n(w - c)} ${n(h)}Z`
  );
}

// Uma volta de caneta em torno de um retângulo, que passa um pouco do ponto onde começou.
export function riscoDeCaneta(
  { largura: w, altura: h, semente }: { largura: number; altura: number; semente: number },
) {
  const sortear = sorteio(semente);
  const p = (x: number, y: number) => `${n(x + (sortear() - 0.5) * 4)} ${n(y + (sortear() - 0.5) * 4)}`;
  const raio = 7;
  return [
    `M${p(raio + 6, 0)}Q${p(w / 2, -1)} ${p(w - raio, 0)}Q${p(w + 1, 0)} ${p(w, raio)}`,
    `L${p(w, h - raio)}Q${p(w, h + 1)} ${p(w - raio, h)}`,
    `Q${p(w / 2, h + 1)} ${p(raio, h)}Q${p(-1, h)} ${p(0, h - raio)}`,
    `L${p(0, raio)}Q${p(0, -1)} ${p(raio + 14, -1)}`,
  ].join("");
}

// Bloco de borracha cortado à mão: um retângulo com a borda levemente irregular.
export function contornoDaBorracha(
  { largura: w, altura: h, semente }: { largura: number; altura: number; semente: number },
) {
  const sortear = sorteio(semente);
  const pontos: string[] = [];
  const marcar = (x: number, y: number) =>
    pontos.push(`${n(x + (sortear() - 0.5) * 3.6)} ${n(y + (sortear() - 0.5) * 3.6)}`);
  marcar(0, 0);
  for (let x = 11; x < w - 4; x += 11) marcar(x, 0);
  for (let y = 4; y < h - 3; y += 9) marcar(w, y);
  for (let x = w - 5; x > 4; x -= 11) marcar(x, h);
  for (let y = h - 4; y > 3; y -= 9) marcar(0, y);
  return `M${pontos.join("L")}Z`;
}
