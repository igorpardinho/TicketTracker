import { createInterface } from "node:readline";
import { Writable } from "node:stream";

// Lê uma linha do terminal sem exibi-la. O readline desliga o eco sem depender do `stty`, que não existe no
// Windows, e devolve o terminal como estava ao fechar. Responde null se a pessoa cancelar com Ctrl+C.
export async function lerSenha(entrada: NodeJS.ReadableStream, saida: NodeJS.WritableStream, pergunta: string) {
  const descarte = new Writable({ write: (_dados, _codificacao, pronto) => pronto() });
  const leitor = createInterface({ input: entrada, output: descarte, terminal: true, historySize: 0 });
  try {
    return await new Promise<string | null>((resolve, reject) => {
      leitor.once("line", resolve);
      leitor.once("SIGINT", () => resolve(null));
      leitor.once("close", () => resolve(""));
      leitor.once("error", reject);
      // Só pergunta depois de desligar o eco.
      saida.write(pergunta);
    });
  } finally {
    leitor.close();
    saida.write("\n");
  }
}
