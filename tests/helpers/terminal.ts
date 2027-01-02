import { dlopen } from "bun:ffi";

const ESPERA_MS = 20_000;

// No Windows, quem chama os testes pode ter desligado o Ctrl+C, e os processos abertos daqui herdariam isso.
if (process.platform === "win32") {
  const { symbols } = dlopen("kernel32.dll", { SetConsoleCtrlHandler: { args: ["ptr", "bool"], returns: "bool" } });
  symbols.SetConsoleCtrlHandler(null, false);
}

// Abre um script em um terminal de verdade, no Linux, no macOS e no Windows, para testar os que conversam com a pessoa.
// O PATH não leva a lugar nenhum: o script não pode depender de um comando do sistema, como o `stty`.
export function abrirNoTerminal(script: string, env: Record<string, string>) {
  let recebido = "";
  const decoder = new TextDecoder();
  const processo = Bun.spawn([process.execPath, script], {
    env: { ...env, PATH: "/sem-stty" },
    // Criado junto com o processo. Em um `Bun.Terminal` aberto antes, o Linux não entrega o Ctrl+C a ele.
    terminal: {
      cols: 200,
      data: (_, dados) => {
        recebido += decoder.decode(dados, { stream: true });
      },
    },
  });
  const terminal = processo.terminal!;
  const modoInicial = terminal.localFlags;

  // Sem os códigos de cor e de cursor. O Windows pode trocar um espaço por um deles: procure uma palavra só.
  const texto = () => Bun.stripANSI(recebido);

  async function esperar(trecho: string) {
    const limite = Date.now() + ESPERA_MS;
    while (!texto().includes(trecho)) {
      // Com o script encerrado, só falta chegar o que ele já tinha escrito.
      const encerrado = (processo.exitCode ?? processo.signalCode) !== null;
      if (encerrado) await Bun.sleep(500);
      if (texto().includes(trecho)) return;
      if (encerrado || Date.now() > limite) throw new Error(`"${trecho}" não apareceu no terminal:\n${texto()}`);
      await Bun.sleep(20);
    }
  }

  return {
    texto,
    esperar,
    codigo: processo.exited,
    // Se o terminal está como foi aberto: mostra o que se digita, lê por linha e atende o Ctrl+C.
    // No Windows o Bun não informa isso, e a resposta é sempre sim.
    normal: () => terminal.localFlags === modoInicial,
    digitar: (teclas: string) => terminal.write(teclas),
    async responder(pergunta: string, resposta: string) {
      await esperar(pergunta);
      terminal.write(`${resposta}\r`);
    },
    async [Symbol.asyncDispose]() {
      processo.kill();
      await terminal[Symbol.asyncDispose]();
    },
  };
}
