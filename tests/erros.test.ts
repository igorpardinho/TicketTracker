import { expect, test } from "bun:test";
import { Elysia } from "elysia";
import { tratamentoDeErros } from "../src/erros";
import { ErroDeDominio } from "../src/modules/erros";

class ErroDeTeste extends ErroDeDominio {}

const responder = (erro: Error) =>
  new Elysia()
    .use(tratamentoDeErros)
    .get("/", () => {
      throw erro;
    })
    .handle(new Request("http://localhost/"));

test.each([
  ["nao_autenticado", 401],
  ["sem_permissao", 403],
  ["nao_encontrado", 404],
  ["conflito", 409],
  ["muitas_tentativas", 429],
] as const)("erro do tipo %p responde %p com a mensagem", async (tipo, status) => {
  const res = await responder(new ErroDeTeste(tipo, "Não deu"));
  expect(res.status).toBe(status);
  expect(await res.json()).toEqual({ erro: "Não deu" });
  expect(res.headers.get("retry-after")).toBeNull();
});

test("código e tempo de espera chegam a quem chamou", async () => {
  const res = await responder(new ErroDeTeste("muitas_tentativas", "Espere", { codigo: "x", segundosDeEspera: 30 }));
  expect(await res.json()).toEqual({ erro: "Espere", codigo: "x" });
  expect(res.headers.get("retry-after")).toBe("30");
});
