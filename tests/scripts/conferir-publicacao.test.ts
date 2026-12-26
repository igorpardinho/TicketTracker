import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { conferir } from "../../scripts/conferir-publicacao";
import { createDemonstracao } from "../../src/demonstracao/app";
import { LIMITES } from "../../src/demonstracao/visitas";
import { abrirDemonstracaoDeTeste } from "../helpers/demonstracao";

let demo: Awaited<ReturnType<typeof abrirDemonstracaoDeTeste>>;
let aplicacao: ReturnType<typeof createDemonstracao>;
let web: string;

beforeAll(async () => {
  demo = await abrirDemonstracaoDeTeste("conferir");
  await demo.montar();
  web = await mkdtemp(join(tmpdir(), "conferir-"));
  await Bun.write(join(web, "index.html"), '<!doctype html><script src="/assets/a.js"></script>');
  await Bun.write(join(web, "assets/a.js"), "Entre e mexa à vontade");
  aplicacao = createDemonstracao({
    controle: demo.controle,
    bancos: demo.bancos,
    segredo: "segredo-de-teste",
    segredoDaLimpeza: "segredo-da-limpeza",
    cookieSeguro: true,
    web,
    // Cada conferência cria duas visitas, e todas vêm do mesmo endereço.
    limites: { ...LIMITES, novasPorHora: 1_000 },
  });
});
afterAll(async () => {
  await aplicacao?.encerrar();
  await demo?.fechar();
  await rm(web, { recursive: true });
});

type Pedir = (request: Request) => Promise<Response>;
const real: Pedir = async (request) => aplicacao.app.handle(request);
const conferirCom = (pedir: Pedir, cabecalhos = {}) =>
  conferir("http://localhost", { pedir, cabecalhos, esperaMs: 1, registrar: () => {} });

// Troca a resposta de um endereço, para simular uma publicação com defeito.
const comDefeito = (caminho: string, resposta: () => Response): Pedir => (request) =>
  new URL(request.url).pathname === caminho ? Promise.resolve(resposta()) : real(request);

test("aprova uma publicação que funciona", async () => {
  await conferirCom(real);
});

test("recusa uma publicação com a tela de login comum no lugar da capa", async () => {
  const comum = comDefeito("/assets/a.js", () => new Response("Não tem conta? Peça a um administrador."));
  await expect(conferirCom(comum)).rejects.toThrow("A página publicada não é a da demonstração");
});

test("envia em todos os pedidos os cabeçalhos recebidos", async () => {
  const semCabecalho: string[] = [];
  await conferirCom((request) => {
    if (request.headers.get("x-passe") !== "sim") semCabecalho.push(request.url);
    return real(request);
  }, { "x-passe": "sim" });
  expect(semCabecalho).toEqual([]);
});

test("espera a publicação acordar", async () => {
  let quedas = 2;
  await conferirCom(async (request) => {
    if (quedas-- > 0) return new Response("acordando", { status: 503 });
    return real(request);
  });
});

test.each([
  ["o banco está fora", "/health", () => new Response("", { status: 503 }), "/health"],
  ["a página não abre", "/", () => new Response("", { status: 404 }), "página"],
  ["a página perdeu a política de segurança", "/", () => new Response('<script src="/assets/a.js"></script>'), "política"],
  ["o script da página não abre", "/assets/a.js", () => new Response("", { status: 404 }), "/assets/a.js"],
  ["o código-fonte está exposto", "/index.js", () => new Response("const segredo"), "/index.js"],
  ["a documentação está aberta", "/openapi", () => new Response("docs"), "/openapi"],
  ["a limpeza está aberta", "/demonstracao/limpeza", () => Response.json({ apagadas: 0 }), "/demonstracao/limpeza"],
  ["não dá para entrar", "/demonstracao/entrar", () => new Response("", { status: 500 }), "solicitante"],
  ["não dá para recomeçar", "/demonstracao/recomecar", () => new Response("", { status: 500 }), "recomeçar"],
  ["recomeçar não apaga nada", "/demonstracao/recomecar", () => Response.json({}), "continua na lista"],
])("reprova se %s", async (_, caminho, resposta, mensagem) => {
  await expect(conferirCom(comDefeito(caminho, resposta))).rejects.toThrow(mensagem);
});
