import { expect, test } from "bun:test";
import { abrirNoTerminal } from "../helpers/terminal";

// A senha é lida antes da conexão. Com a porta fechada, estes testes não precisam do banco.
const SEM_BANCO = "postgres://ninguem@127.0.0.1:1/nada";
const SENHA = "senha-de-mentira-1";

const abrir = (DATABASE_URL = SEM_BANCO) => abrirNoTerminal("scripts/criar-admin.ts", { DATABASE_URL });

// Responde até a pergunta da senha, que só aparece com o eco já desligado.
async function chegarNaSenha(terminal: ReturnType<typeof abrir>) {
  await terminal.responder("Nome:", "Ana");
  await terminal.responder("E-mail:", "ana@empresa.com");
  await terminal.esperar("(mínimo");
  expect(terminal.normal()).toBe(process.platform === "win32");
}

test("em terminal sem stty, lê a senha sem mostrá-la e devolve o terminal ao normal", async () => {
  await using terminal = abrir();
  await chegarNaSenha(terminal);
  terminal.digitar(`${SENHA}\r`);
  // Chegou à conexão, então os dados passaram pela validação.
  await terminal.esperar("ECONNREFUSED");
  expect(await terminal.codigo).toBe(1);
  expect(terminal.texto()).not.toContain(SENHA);
  expect(terminal.normal()).toBe(true);
});

test("Ctrl+C na senha cancela, sem mostrar o que foi digitado, e devolve o terminal ao normal", async () => {
  await using terminal = abrir();
  await chegarNaSenha(terminal);
  terminal.digitar("parcial\x03");
  await terminal.esperar("Cancelado");
  expect(await terminal.codigo).toBe(130);
  expect(terminal.texto()).not.toContain("parcial");
  expect(terminal.normal()).toBe(true);
});

test("fim de entrada na senha é recusado como senha vazia e devolve o terminal ao normal", async () => {
  await using terminal = abrir();
  await chegarNaSenha(terminal);
  terminal.digitar("\x04");
  await terminal.esperar("inválidos");
  expect(await terminal.codigo).toBe(1);
  expect(terminal.normal()).toBe(true);
});

test("com a senha já lida e o banco sem responder, Ctrl+C volta a encerrar o script", async () => {
  const conexao = Promise.withResolvers<void>();
  using mudo = Bun.listen({ hostname: "127.0.0.1", port: 0, socket: { open: () => conexao.resolve(), data() {} } });
  await using terminal = abrir(`postgres://ninguem@127.0.0.1:${mudo.port}/nada`);
  await chegarNaSenha(terminal);
  terminal.digitar(`${SENHA}\r`);
  await conexao.promise;
  expect(terminal.normal()).toBe(true);
  terminal.digitar("\x03");
  expect(await terminal.codigo).not.toBe(0);
  // Se o Ctrl+C fosse ignorado, o script só terminaria ao desistir da conexão.
  expect(terminal.texto()).not.toContain("Falha");
});
