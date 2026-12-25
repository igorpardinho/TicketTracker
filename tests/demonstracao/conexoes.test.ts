import { expect, test } from "bun:test";
import { criarConexoes } from "../../src/demonstracao/conexoes";

// Nenhum teste daqui consulta o banco, então a conexão nunca é aberta.
const abrir = (maximo: number) =>
  criarConexoes({ bancos: { urlDe: (banco) => `postgres://ninguem@127.0.0.1:1/${banco}` }, cookieSeguro: true, proxyConfiavel: false, maximo });

test("reaproveita o sistema já montado de cada visita", async () => {
  const conexoes = abrir(2);
  const primeira = await conexoes.usar("a", async ({ app }) => app);
  expect(await conexoes.usar("a", async ({ app }) => app)).toBe(primeira);
});

test("ao passar do máximo, solta a usada há mais tempo", async () => {
  const conexoes = abrir(2);
  const a = await conexoes.usar("a", async ({ app }) => app);
  const b = await conexoes.usar("b", async ({ app }) => app);
  await conexoes.usar("a", async () => {});
  await conexoes.usar("c", async () => {});
  expect(conexoes.quantas()).toBe(2);
  expect(await conexoes.usar("a", async ({ app }) => app)).toBe(a);
  expect(await conexoes.usar("b", async ({ app }) => app)).not.toBe(b);
});

test("não solta uma visita no meio de um pedido", async () => {
  const conexoes = abrir(1);
  await conexoes.usar("a", async ({ app }) => {
    await conexoes.usar("b", async () => {});
    expect(await conexoes.usar("a", async (outra) => outra.app)).toBe(app);
  });
});
