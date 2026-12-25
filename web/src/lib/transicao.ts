import { comMovimento } from "./movimento";

// Troca a tela com `mudar`. Com `animar`, o navegador transforma a ficha da fila na folha do chamado, ou o
// contrário: são os elementos que têm `view-transition-name: ficha` antes e depois.
export async function trocarTela(mudar: () => Promise<void>, animar: boolean) {
  if (!animar || !comMovimento() || !document.startViewTransition) return mudar();
  const transicao = document.startViewTransition(mudar);
  // Uma troca nova interrompe a anterior, que rejeita `ready`. A tela muda do mesmo jeito.
  transicao.ready.catch(() => {});
  await transicao.finished;
}
