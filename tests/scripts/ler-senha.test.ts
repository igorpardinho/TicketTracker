import { beforeEach, expect, test } from "bun:test";
import { PassThrough, Writable } from "node:stream";
import { lerSenha } from "../../scripts/ler-senha";

// Terminal de mentira, que registra se o eco está desligado. O de verdade está em criar-admin-terminal.test.ts.
class Terminal extends PassThrough {
  isTTY = true;
  semEco = false;
  setRawMode(ativo: boolean) {
    this.semEco = ativo;
    return this;
  }
}

let entrada: Terminal;
let exibido: string;

beforeEach(() => {
  entrada = new Terminal();
  exibido = "";
});

function ler() {
  const saida = new Writable({
    write(dados, _codificacao, pronto) {
      exibido += dados;
      pronto();
    },
  });
  return lerSenha(entrada, saida, "Senha: ");
}

test("lê a senha sem exibi-la e devolve o terminal ao normal", async () => {
  const senha = ler();
  expect(entrada.semEco).toBe(true);
  entrada.write("ação");
  entrada.write(" 123\r");
  expect(await senha).toBe("ação 123");
  expect(entrada.semEco).toBe(false);
  expect(exibido).toBe("Senha: \n");
});

test("backspace corrige a senha digitada", async () => {
  const senha = ler();
  entrada.write("abx\x7fc\r");
  expect(await senha).toBe("abc");
});

test("Ctrl+C cancela e devolve o terminal ao normal", async () => {
  const senha = ler();
  entrada.write("parcial\x03");
  expect(await senha).toBeNull();
  expect(entrada.semEco).toBe(false);
  expect(exibido).toBe("Senha: \n");
});

test("fim da entrada devolve senha vazia e o terminal ao normal", async () => {
  const senha = ler();
  entrada.end();
  expect(await senha).toBe("");
  expect(entrada.semEco).toBe(false);
});

test("erro de leitura é repassado e o terminal volta ao normal", async () => {
  const senha = ler();
  entrada.emit("error", new Error("terminal perdido"));
  await expect(senha).rejects.toThrow("terminal perdido");
  expect(entrada.semEco).toBe(false);
});
