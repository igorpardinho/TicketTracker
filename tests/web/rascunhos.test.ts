import { beforeEach, expect, test } from "bun:test";
import { chaveDaVia, respostas } from "../../web/src/lib/rascunhos";

const vazio = { conteudo: "", enviando: false, erro: null, chave: null };

beforeEach(() => respostas.apagarTudo());

test("cada pessoa, chamado e via tem o seu rascunho", () => {
  respostas.escrever(chaveDaVia(1, 48, "branca"), "resposta");
  expect(respostas.ler(chaveDaVia(1, 48, "branca")).conteudo).toBe("resposta");
  expect(respostas.ler(chaveDaVia(1, 48, "amarela"))).toEqual(vazio);
  expect(respostas.ler(chaveDaVia(1, 47, "branca"))).toEqual(vazio);
  expect(respostas.ler(chaveDaVia(2, 48, "branca"))).toEqual(vazio);
  expect(respostas.ler(chaveDaVia(14, 8, "branca"))).toEqual(vazio);
});

test("apaga um rascunho com texto vazio, ou todos de uma vez", () => {
  respostas.escrever(chaveDaVia(1, 48, "branca"), "a");
  respostas.escrever(chaveDaVia(1, 48, "branca"), "");
  expect(respostas.ler(chaveDaVia(1, 48, "branca"))).toEqual(vazio);
  respostas.escrever(chaveDaVia(1, 48, "amarela"), "b");
  respostas.apagarTudo();
  expect(respostas.ler(chaveDaVia(1, 48, "amarela"))).toEqual(vazio);
});

test("o envio que dá certo apaga o rascunho, e o que falha guarda o texto com o motivo", () => {
  respostas.escrever(chaveDaVia(1, 48, "branca"), "oi");
  respostas.comecarEnvio(chaveDaVia(1, 48, "branca"));
  expect(respostas.ler(chaveDaVia(1, 48, "branca"))).toEqual({ conteudo: "oi", enviando: true, erro: null, chave: expect.any(String) });
  respostas.falhou(chaveDaVia(1, 48, "branca"), "Sem rede");
  expect(respostas.ler(chaveDaVia(1, 48, "branca"))).toEqual({ conteudo: "oi", enviando: false, erro: "Sem rede", chave: expect.any(String) });
  respostas.comecarEnvio(chaveDaVia(1, 48, "branca"));
  expect(respostas.ler(chaveDaVia(1, 48, "branca")).erro).toBeNull();
  respostas.entregue(chaveDaVia(1, 48, "branca"));
  expect(respostas.ler(chaveDaVia(1, 48, "branca"))).toEqual(vazio);
});

test("um envio que termina depois de a pessoa sair da conta não mexe no que veio depois", () => {
  respostas.escrever(chaveDaVia(1, 48, "branca"), "antigo");
  respostas.comecarEnvio(chaveDaVia(1, 48, "branca"));
  respostas.apagarTudo();
  respostas.falhou(chaveDaVia(1, 48, "branca"), "Sem rede");
  expect(respostas.ler(chaveDaVia(1, 48, "branca"))).toEqual(vazio);
  respostas.escrever(chaveDaVia(1, 48, "branca"), "novo");
  respostas.entregue(chaveDaVia(1, 48, "branca"));
  expect(respostas.ler(chaveDaVia(1, 48, "branca")).conteudo).toBe("novo");
});

test("a chave do envio continua a mesma depois de falhar, mesmo com o texto mudado", () => {
  const via = chaveDaVia(1, 48, "branca");
  respostas.escrever(via, "oi");
  const primeira = respostas.comecarEnvio(via);
  expect(primeira).toBeTruthy();
  respostas.falhou(via, "Sem rede");
  respostas.escrever(via, "oi, tudo bem?");
  expect(respostas.comecarEnvio(via)).toBe(primeira);
});

test.each([
  ["depois de entregue", (via: string) => respostas.entregue(via)],
  ["depois de apagar o texto", (via: string) => respostas.escrever(via, "")],
  ["depois de trocarChave", (via: string) => respostas.trocarChave(via)],
])("%s, o envio seguinte usa outra chave", (_, terminar) => {
  const via = chaveDaVia(1, 48, "branca");
  respostas.escrever(via, "oi");
  const primeira = respostas.comecarEnvio(via);
  terminar(via);
  respostas.escrever(via, "oi");
  expect(respostas.comecarEnvio(via)).not.toBe(primeira);
});

test("trocarChave mantém o texto e não recria um rascunho apagado", () => {
  const via = chaveDaVia(1, 48, "branca");
  respostas.escrever(via, "oi");
  respostas.trocarChave(via);
  expect(respostas.ler(via).conteudo).toBe("oi");
  respostas.apagarTudo();
  respostas.trocarChave(via);
  expect(respostas.ler(via)).toEqual(vazio);
});
