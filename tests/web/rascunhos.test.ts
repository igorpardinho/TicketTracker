import { beforeEach, expect, test } from "bun:test";
import { rascunhos } from "../../web/src/lib/rascunhos";

const vazio = { texto: "", enviando: false, erro: null };

beforeEach(() => rascunhos.apagarTudo());

test("cada pessoa, chamado e via tem o seu rascunho", () => {
  rascunhos.escrever(1, 48, "branca", "resposta");
  expect(rascunhos.ler(1, 48, "branca").texto).toBe("resposta");
  expect(rascunhos.ler(1, 48, "amarela")).toEqual(vazio);
  expect(rascunhos.ler(1, 47, "branca")).toEqual(vazio);
  expect(rascunhos.ler(2, 48, "branca")).toEqual(vazio);
  expect(rascunhos.ler(14, 8, "branca")).toEqual(vazio);
});

test("apaga um rascunho com texto vazio, ou todos de uma vez", () => {
  rascunhos.escrever(1, 48, "branca", "a");
  rascunhos.escrever(1, 48, "branca", "");
  expect(rascunhos.ler(1, 48, "branca")).toEqual(vazio);
  rascunhos.escrever(1, 48, "amarela", "b");
  rascunhos.apagarTudo();
  expect(rascunhos.ler(1, 48, "amarela")).toEqual(vazio);
});

test("o envio que dá certo apaga o rascunho, e o que falha guarda o texto com o motivo", () => {
  rascunhos.escrever(1, 48, "branca", "oi");
  rascunhos.comecarEnvio(1, 48, "branca");
  expect(rascunhos.ler(1, 48, "branca")).toEqual({ texto: "oi", enviando: true, erro: null });
  rascunhos.falhou(1, 48, "branca", "Sem rede");
  expect(rascunhos.ler(1, 48, "branca")).toEqual({ texto: "oi", enviando: false, erro: "Sem rede" });
  rascunhos.comecarEnvio(1, 48, "branca");
  expect(rascunhos.ler(1, 48, "branca").erro).toBeNull();
  rascunhos.entregue(1, 48, "branca");
  expect(rascunhos.ler(1, 48, "branca")).toEqual(vazio);
});

test("um envio que termina depois de a pessoa sair da conta não mexe no que veio depois", () => {
  rascunhos.escrever(1, 48, "branca", "antigo");
  rascunhos.comecarEnvio(1, 48, "branca");
  rascunhos.apagarTudo();
  rascunhos.falhou(1, 48, "branca", "Sem rede");
  expect(rascunhos.ler(1, 48, "branca")).toEqual(vazio);
  rascunhos.escrever(1, 48, "branca", "novo");
  rascunhos.entregue(1, 48, "branca");
  expect(rascunhos.ler(1, 48, "branca").texto).toBe("novo");
});
