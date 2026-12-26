import { afterAll, beforeAll, beforeEach, expect, spyOn, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp } from "../../src/app";
import { CAMINHOS_DO_SISTEMA, createDemonstracao } from "../../src/demonstracao/app";
import { visitas as tabela } from "../../src/demonstracao/schema";
import { LIMITES } from "../../src/demonstracao/visitas";
import { abrirDemonstracaoDeTeste } from "../helpers/demonstracao";

let demo: Awaited<ReturnType<typeof abrirDemonstracaoDeTeste>>;
let web: string;
const abertas: ReturnType<typeof createDemonstracao>[] = [];

beforeAll(async () => {
  demo = await abrirDemonstracaoDeTeste("app");
  web = await mkdtemp(join(tmpdir(), "demo-"));
  await Bun.write(join(web, "index.html"), "<!doctype html><title>front</title>");
});
afterAll(async () => {
  await demo?.fechar();
  await rm(web, { recursive: true });
});
beforeEach(async () => {
  for (const aberta of abertas.splice(0)) await aberta.encerrar();
  await demo.limpar();
  await demo.montar();
});

// Guarda os cookies entre os pedidos, como um navegador.
function abrirNavegador(aplicacao: ReturnType<typeof createDemonstracao>, origem = "203.0.113.9") {
  const cookies = new Map<string, string>();
  return {
    cookies,
    async pedir(metodo: string, caminho: string, corpo?: unknown) {
      const res = await aplicacao.app.handle(
        new Request(`http://localhost${caminho}`, {
          method: metodo,
          headers: {
            "content-type": "application/json",
            "x-forwarded-for": origem,
            cookie: [...cookies].map((par) => par.join("=")).join("; "),
          },
          body: corpo === undefined ? undefined : JSON.stringify(corpo),
        }),
      );
      for (const linha of res.headers.getSetCookie()) {
        const [nome, valor] = linha.split(";")[0]!.split("=");
        cookies.set(nome!, valor!);
      }
      return res;
    },
    entrar(perfil: string) {
      return this.pedir("POST", "/demonstracao/entrar", { perfil });
    },
  };
}

// O que ficou para depois da resposta.
const tarefas: Promise<unknown>[] = [];

function abrir(limites: Partial<typeof LIMITES> = {}) {
  const aplicacao = createDemonstracao({
    controle: demo.controle,
    bancos: demo.bancos,
    segredo: "segredo-de-teste",
    segredoDaLimpeza: "segredo-da-limpeza",
    cookieSeguro: true,
    proxyConfiavel: true,
    web,
    limites: { ...LIMITES, ...limites },
    depois: (tarefa) => tarefas.push(tarefa),
  });
  abertas.push(aplicacao);
  return aplicacao;
}

const visitasAbertas = async () => (await demo.bancos.listar("visita")).length;
const lerErro = async (res: Response) => ((await res.json()) as { erro: string }).erro;

test.each([
  ["solicitante", "Ana"],
  ["atendente", "Caio"],
  ["admin", "Renata"],
])("entra como %s sem senha", async (perfil, nome) => {
  const pessoa = abrirNavegador(abrir());
  const res = await pessoa.entrar(perfil);
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ id: expect.any(Number), nome, email: expect.any(String), perfil, ativo: true });
  const gravados = res.headers.getSetCookie();
  expect(gravados.map((linha) => linha.split("=")[0]).sort()).toEqual(["sessao", "visita"]);
  for (const linha of gravados) {
    for (const protecao of ["HttpOnly", "Secure", "SameSite=Lax"]) expect(linha).toContain(protecao);
  }
  const eu = await pessoa.pedir("GET", "/auth/eu");
  expect(await eu.json()).toMatchObject({ nome, perfil });
  expect(eu.headers.get("x-frame-options")).toBe("DENY");
});

test("abre como solicitante e atende como atendente, na mesma visita", async () => {
  const pessoa = abrirNavegador(abrir());
  await pessoa.entrar("solicitante");
  const sessaoDeAna = pessoa.cookies.get("sessao");
  const aberto = await pessoa.pedir("POST", "/chamados", { titulo: "Mouse sem fio", descricao: "Não conecta" });
  expect(aberto.status).toBe(201);
  const { id } = (await aberto.json()) as { id: number };

  await pessoa.entrar("atendente");
  expect((await pessoa.pedir("PATCH", `/chamados/${id}/status`, { status: "em_andamento" })).status).toBe(200);
  expect(await visitasAbertas()).toBe(1);
  // Trocar de perfil encerra a sessão anterior.
  pessoa.cookies.set("sessao", sessaoDeAna!);
  expect((await pessoa.pedir("GET", "/auth/eu")).status).toBe(401);
});

test("uma visita não alcança os dados da outra, nem com o cookie de sessão dela", async () => {
  const aplicacao = abrir();
  const [uma, outra] = [abrirNavegador(aplicacao), abrirNavegador(aplicacao)];
  await uma.entrar("solicitante");
  await outra.entrar("atendente");
  await uma.pedir("POST", "/chamados", { titulo: "Só desta visita", descricao: "x" });
  expect(await (await uma.pedir("GET", "/chamados")).text()).toContain("Só desta visita");
  expect(await (await outra.pedir("GET", "/chamados")).text()).not.toContain("Só desta visita");
  outra.cookies.set("sessao", uma.cookies.get("sessao")!);
  expect((await outra.pedir("GET", "/chamados")).status).toBe(401);
});

test("sem visita, o sistema responde 401 e pede para começar por um perfil", async () => {
  const pessoa = abrirNavegador(abrir());
  for (const [metodo, caminho, corpo] of [
    ["GET", "/chamados"],
    ["GET", "/auth/eu"],
    ["POST", "/auth/login", { email: "ana@exemplo.com", senha: "demonstracao" }],
  ] as const) {
    const res = await pessoa.pedir(metodo, caminho, corpo);
    expect(res.status).toBe(401);
    expect(await lerErro(res)).toContain("Comece por um dos perfis");
  }
  expect(await visitasAbertas()).toBe(0);
});

test("visita vencida responde 401 na hora, mesmo com a conexão já aberta", async () => {
  const pessoa = abrirNavegador(abrir());
  await pessoa.entrar("atendente");
  expect((await pessoa.pedir("GET", "/chamados")).status).toBe(200);
  await demo.controle.update(tabela).set({ expiraEm: new Date(Date.now() - 1_000) });
  const res = await pessoa.pedir("GET", "/chamados");
  expect(res.status).toBe(401);
  expect(await lerErro(res)).toContain("Sua demonstração terminou");
  expect(await (await pessoa.pedir("GET", "/demonstracao")).json()).toMatchObject({ expiraEm: null, terminou: true, vaga: true });
  // Escolher um perfil começa outra.
  expect((await pessoa.entrar("atendente")).status).toBe(200);
  expect((await pessoa.pedir("GET", "/chamados")).status).toBe(200);
});

test("perfil desativado responde 403 e diz como continuar", async () => {
  const pessoa = abrirNavegador(abrir());
  const { id } = (await (await pessoa.entrar("atendente")).json()) as { id: number };
  await pessoa.entrar("admin");
  await pessoa.pedir("PATCH", `/usuarios/${id}/ativo`, { ativo: false });
  const res = await pessoa.entrar("atendente");
  expect(res.status).toBe(403);
  expect(await lerErro(res)).toContain("Caio foi desativada");
  // A sessão atual continua valendo.
  expect((await pessoa.pedir("GET", "/usuarios")).status).toBe(200);
});

test("conta criada pelo admin entra com e-mail e senha dentro da visita", async () => {
  const pessoa = abrirNavegador(abrir());
  await pessoa.entrar("admin");
  const conta = { nome: "Lia", email: "lia@exemplo.com", perfil: "atendente", senha: "senha-da-lia" };
  expect((await pessoa.pedir("POST", "/usuarios", conta)).status).toBe(201);
  const res = await pessoa.pedir("POST", "/auth/login", { email: conta.email, senha: conta.senha });
  expect(res.status).toBe(200);
  expect(await (await pessoa.pedir("GET", "/auth/eu")).json()).toMatchObject({ nome: "Lia" });
});

test("recusa o que passa do limite de chamados, comentários e contas", async () => {
  // O modelo já traz 14 chamados, 23 comentários e 5 contas.
  const pessoa = abrirNavegador(abrir({ chamados: 15, comentarios: 24, contas: 6 }));
  await pessoa.entrar("solicitante");
  const chamado = { titulo: "x", descricao: "x" };
  const aberto = await pessoa.pedir("POST", "/chamados", chamado);
  expect(aberto.status).toBe(201);
  const { id } = (await aberto.json()) as { id: number };
  for (const caminho of ["/chamados", "/chamados/"]) {
    const res = await pessoa.pedir("POST", caminho, chamado);
    expect(res.status).toBe(403);
    expect(await lerErro(res)).toContain("limite de chamados");
  }
  expect((await pessoa.pedir("POST", `/chamados/${id}/comentarios`, { texto: "x" })).status).toBe(201);
  expect((await pessoa.pedir("POST", `/chamados/${id}/comentarios`, { texto: "x" })).status).toBe(403);
  await pessoa.entrar("admin");
  const conta = (nome: string) => ({ nome, email: `${nome}@exemplo.com`, perfil: "solicitante", senha: "senha-longa" });
  expect((await pessoa.pedir("POST", "/usuarios", conta("a"))).status).toBe(201);
  expect((await pessoa.pedir("POST", "/usuarios", conta("b"))).status).toBe(403);
  // Ler continua livre.
  expect((await pessoa.pedir("GET", "/chamados")).status).toBe(200);
});

test("a página, a situação e /health respondem sem visita e não criam banco", async () => {
  const pessoa = abrirNavegador(abrir());
  expect(await (await pessoa.pedir("GET", "/entrar")).text()).toContain("<title>front</title>");
  expect((await pessoa.pedir("GET", "/health")).status).toBe(200);
  const situacao = await pessoa.pedir("GET", "/demonstracao");
  expect(await situacao.json()).toEqual({ expiraEm: null, terminou: false, vaga: true, proximaVaga: null });
  expect(pessoa.cookies.size).toBe(0);
  expect(await visitasAbertas()).toBe(0);
});

test("a situação diz quando a visita termina", async () => {
  const pessoa = abrirNavegador(abrir());
  await pessoa.entrar("admin");
  const { expiraEm, terminou } = (await (await pessoa.pedir("GET", "/demonstracao")).json()) as { expiraEm: string; terminou: boolean };
  expect(new Date(expiraEm).getTime() - Date.now()).toBeWithin(23.9 * 3_600_000, 24.1 * 3_600_000);
  expect(terminou).toBe(false);
});

test("perfil fora da lista é recusado, e e-mail ou id enviados não mudam a conta", async () => {
  const pessoa = abrirNavegador(abrir());
  expect((await pessoa.entrar("dono")).status).toBe(422);
  expect((await pessoa.pedir("POST", "/demonstracao/entrar", {})).status).toBe(422);
  expect(await visitasAbertas()).toBe(0);
  const res = await pessoa.pedir("POST", "/demonstracao/entrar", { perfil: "solicitante", email: "renata@exemplo.com", id: 3 });
  if (res.status === 200) expect(await res.json()).toMatchObject({ nome: "Ana" });
  else expect(res.status).toBe(422);
});

test("cheia ou com visitas demais, diz quanto esperar", async () => {
  const aplicacao = abrir({ visitas: 2, novasPorHora: 1 });
  await abrirNavegador(aplicacao, "198.51.100.1").entrar("admin");
  const repetida = await abrirNavegador(aplicacao, "198.51.100.1").entrar("admin");
  expect(repetida.status).toBe(429);
  expect(Number(repetida.headers.get("retry-after"))).toBeWithin(3_590, 3_601);
  await abrirNavegador(aplicacao, "198.51.100.2").entrar("admin");
  const pessoa = abrirNavegador(aplicacao, "198.51.100.3");
  const cheia = await pessoa.entrar("admin");
  expect(cheia.status).toBe(503);
  expect(Number(cheia.headers.get("retry-after"))).toBeGreaterThan(80_000);
  expect(await (await pessoa.pedir("GET", "/demonstracao")).json()).toMatchObject({ vaga: false, proximaVaga: expect.any(String) });
});

test("recomeçar traz os dados de volta ao começo", async () => {
  const pessoa = abrirNavegador(abrir());
  expect((await pessoa.pedir("POST", "/demonstracao/recomecar", { perfil: "admin" })).status).toBe(401);
  await pessoa.entrar("solicitante");
  await pessoa.pedir("POST", "/chamados", { titulo: "Vai sumir", descricao: "x" });
  const res = await pessoa.pedir("POST", "/demonstracao/recomecar", { perfil: "atendente" });
  expect(res.status).toBe(200);
  expect(await res.json()).toMatchObject({ nome: "Caio" });
  const lista = await (await pessoa.pedir("GET", "/chamados")).text();
  expect(lista).not.toContain("Vai sumir");
  expect(JSON.parse(lista)).toHaveLength(14);
  await Promise.all(tarefas.splice(0));
  expect(await visitasAbertas()).toBe(1);
});

test("recomeçar não espera o banco anterior ser apagado", async () => {
  const pessoa = abrirNavegador(abrir());
  await pessoa.entrar("solicitante");
  await Promise.all(tarefas.splice(0));
  const { promise: espera, resolve: soltar } = Promise.withResolvers<void>();
  const apagar = spyOn(demo.bancos, "apagar").mockImplementation(() => espera);
  const res = pessoa.pedir("POST", "/demonstracao/recomecar", { perfil: "solicitante" });
  const primeiro = await Promise.race([res.then(({ status }) => status), Bun.sleep(4_000).then(() => "esperou")]);
  soltar();
  await res;
  await Promise.all(tarefas.splice(0));
  apagar.mockRestore();
  expect(primeiro).toBe(200);
});

test("todo caminho do sistema é entregue à visita", () => {
  const { app } = abrir();
  const doSistema = createApp({ db: undefined as never, cookieSeguro: true }).routes.map(({ path }) => `/${path.split("/")[1]}`);
  const faltando = [...new Set(doSistema)].filter((caminho) => caminho !== "/health" && !CAMINHOS_DO_SISTEMA.includes(caminho));
  expect(faltando).toEqual([]);
  expect(app.routes.length).toBeGreaterThan(0);
});
