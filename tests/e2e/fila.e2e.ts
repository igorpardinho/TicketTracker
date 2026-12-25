import { expect, test, type Page } from "@playwright/test";
import { comSessao, larguraQueSobra, titulo } from "./ajuda";

const fichas = (page: Page) => page.getByRole("list", { name: "Chamados" }).getByRole("link");
const divisoria = (page: Page, nome: string) =>
  page.getByRole("navigation", { name: "Situação" }).getByRole("link", { name: nome });
const busca = (page: Page) => page.getByRole("searchbox", { name: "Buscar por título, número ou solicitante" });

const chamado = (id: number, titulo = `Chamado de teste ${id}`, status = "aberto") => ({
  id,
  titulo,
  descricao: "Descrição",
  status,
  dataCriacao: "2026-12-22T12:14:00.000Z",
  usuario: { id: 1, nome: "Ana" },
});

// Finge que a pessoa trocou de aba no navegador, ou voltou.
const esconderAba = (page: Page, escondida: boolean) =>
  page.evaluate(`Object.defineProperty(document, "hidden", { configurable: true, get: () => ${escondida} });
    document.dispatchEvent(new Event("visibilitychange"))`);

test.beforeEach(({ page }) => comSessao(page, "caio"));

test("abre nos chamados abertos, com a contagem de cada situação", async ({ page }) => {
  await page.goto("/fila");
  await expect(divisoria(page, "Abertos 2")).toHaveAttribute("aria-current", "page");
  for (const nome of ["Em andamento 1", "Resolvidos 0", "Fechados 1"]) await expect(divisoria(page, nome)).toBeVisible();
  await expect(fichas(page)).toHaveCount(2);
  await expect(fichas(page).nth(0)).toContainText("0004");
  await expect(fichas(page).nth(1)).toContainText("0002");
});

test("a ficha mostra o essencial e leva ao chamado", async ({ page }) => {
  await page.goto("/fila?situacao=em_andamento");
  const ficha = fichas(page).first();
  for (const texto of ["0001", "Impressora do 2º andar puxa duas folhas", "Ana", "22/12/2026"]) {
    await expect(ficha).toContainText(texto);
  }
  await ficha.click();
  await expect(page).toHaveURL("/ficha/1");
});

test("trocar de situação muda o endereço, e o Voltar desfaz", async ({ page }) => {
  await page.goto("/fila");
  await divisoria(page, "Fechados").click();
  await expect(page).toHaveURL("/fila?situacao=fechado");
  await expect(divisoria(page, "Fechados")).toHaveAttribute("aria-current", "page");
  await expect(fichas(page)).toHaveCount(1);
  await expect(fichas(page)).toContainText("Troca de teclado");
  await page.goBack();
  await expect(page).toHaveURL("/fila");
  await expect(fichas(page)).toHaveCount(2);
});

test("a situação do endereço vale ao recarregar, e uma desconhecida mostra os abertos", async ({ page }) => {
  await page.goto("/fila?situacao=fechado");
  await page.reload();
  await expect(fichas(page)).toContainText("Troca de teclado");
  await page.goto("/fila?situacao=x");
  await expect(divisoria(page, "Abertos")).toHaveAttribute("aria-current", "page");
});

test("a busca olha todas as situações e fica no endereço", async ({ page }) => {
  await comSessao(page, "renata");
  await page.goto("/contas");
  await page.getByRole("link", { name: "Fila" }).click();
  await busca(page).pressSequentially("TÉCLADO");
  await expect(page.getByText("1 resultado em todas as situações")).toBeVisible();
  await expect(fichas(page)).toHaveCount(1);
  await expect(fichas(page)).toContainText("Troca de teclado");
  await expect(fichas(page)).toContainText("Fechado");
  expect(new URL(page.url()).searchParams.get("busca")).toBe("TÉCLADO");
  await page.reload();
  await expect(busca(page)).toHaveValue("TÉCLADO");
  await expect(fichas(page)).toHaveCount(1);
  // Um Voltar sai da fila, em vez de desfazer letra por letra.
  await page.goBack();
  await expect(page).toHaveURL("/contas");
});

test("busca sem resultado oferece limpar", async ({ page }) => {
  await page.goto("/fila?situacao=fechado");
  await busca(page).fill("xyz");
  await expect(page.getByText("Nada encontrado para “xyz”")).toBeVisible();
  await page.getByRole("button", { name: "Limpar busca" }).click();
  await expect(busca(page)).toHaveValue("");
  await expect(busca(page)).toBeFocused();
  await expect(page).toHaveURL("/fila?situacao=fechado");
  await expect(fichas(page)).toHaveCount(1);
});

test("divisória vazia indica outra que tem chamados", async ({ page }) => {
  await page.goto("/fila?situacao=resolvido");
  await expect(page.getByText("Nenhum chamado resolvido.")).toBeVisible();
  await page.getByRole("link", { name: "Ver abertos" }).click();
  await expect(fichas(page)).toHaveCount(2);
});

test("um chamado novo aparece sozinho, sem atrapalhar quem digita", async ({ page }) => {
  await page.clock.install();
  await page.goto("/fila");
  await expect(fichas(page)).toHaveCount(2);
  await page.route("**/chamados", async (rota) => {
    const resposta = await rota.fetch();
    await rota.fulfill({ json: [chamado(5, "Mouse sem pilha"), ...(await resposta.json())] });
  });
  await busca(page).fill("mo");
  await expect(fichas(page)).toHaveCount(1);
  await page.clock.runFor(15_000);
  await expect(fichas(page)).toHaveCount(2);
  await expect(busca(page)).toHaveValue("mo");
  await expect(busca(page)).toBeFocused();
});

test("com a aba escondida não consulta, e ao voltar consulta uma vez", async ({ page }) => {
  await page.clock.install();
  await page.goto("/fila");
  await expect(fichas(page)).toHaveCount(2);
  let consultas = 0;
  page.on("request", (pedido) => (consultas += pedido.url().endsWith("/chamados") ? 1 : 0));
  await esconderAba(page, true);
  await page.clock.runFor(60_000);
  expect(consultas).toBe(0);
  const resposta = page.waitForResponse("**/chamados");
  await esconderAba(page, false);
  await resposta;
  expect(consultas).toBe(1);
});

test("se a rede cair, a fila continua na tela e avisa que está desatualizada", async ({ page }) => {
  await page.clock.install();
  await page.goto("/fila");
  await expect(fichas(page)).toHaveCount(2);
  await page.route("**/chamados", (rota) => rota.abort());
  await page.clock.runFor(15_000);
  await expect(page.getByRole("status")).toHaveText(/^Não foi possível atualizar\. Última atualização às \d\d:\d\d\.$/);
  await expect(fichas(page)).toHaveCount(2);
  await page.unroute("**/chamados");
  await page.clock.runFor(15_000);
  await expect(page.getByRole("status")).toBeEmpty();
});

test("se a primeira consulta falhar, explica e deixa tentar de novo", async ({ page }) => {
  await page.route("**/chamados", (rota) => rota.fulfill({ status: 500, json: { erro: "Erro interno" } }));
  await page.goto("/fila");
  await expect(page.getByRole("alert")).toHaveText("O servidor não conseguiu responder. Tente de novo");
  await page.unroute("**/chamados");
  await page.getByRole("button", { name: "Tentar de novo" }).click();
  await expect(fichas(page)).toHaveCount(2);
});

test("sessão vencida durante a consulta leva ao login", async ({ page, context }) => {
  await page.clock.install();
  await page.goto("/fila");
  await expect(fichas(page)).toHaveCount(2);
  await context.clearCookies();
  await page.clock.runFor(15_000);
  await expect(page).toHaveURL("/entrar?volta=%2Ffila");
});

test("com muitos chamados, mostra aos poucos, e a busca acha os que faltam", async ({ page }) => {
  const muitos = Array.from({ length: 120 }, (_, i) => chamado(120 - i));
  await page.route("**/chamados", (rota) => rota.fulfill({ json: muitos }));
  await page.goto("/fila");
  await expect(fichas(page)).toHaveCount(50);
  await page.getByRole("button", { name: "Mostrar mais" }).click();
  await expect(fichas(page)).toHaveCount(100);
  await expect(fichas(page).nth(50)).toBeFocused();
  await page.getByRole("button", { name: "Mostrar mais" }).click();
  await expect(fichas(page)).toHaveCount(120);
  await expect(page.getByRole("button", { name: "Mostrar mais" })).toHaveCount(0);
  await page.reload();
  await expect(fichas(page)).toHaveCount(50);
  await busca(page).fill("de teste 1");
  await expect(page.getByText("40 resultados em todas as situações")).toBeVisible();
  await busca(page).fill("nº 1");
  await expect(fichas(page)).toHaveCount(1);
});

test("cabe em um celular, mesmo com um título enorme sem espaços", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.route("**/chamados", (rota) => rota.fulfill({ json: [chamado(1, "x".repeat(200))] }));
  await page.goto("/fila");
  await expect(fichas(page)).toHaveCount(1);
  expect(await larguraQueSobra(page)).toBeLessThanOrEqual(0);
  await expect(titulo(page, "Fila")).toBeVisible();
});

test("um acento solto, no meio da digitação, ainda não é uma busca", async ({ page }) => {
  await page.goto("/fila");
  await busca(page).fill("´");
  await expect(divisoria(page, "Abertos 2")).toBeVisible();
  await expect(page.getByText("em todas as situações")).toHaveCount(0);
});

test("a busca funciona mesmo se o navegador recusar a troca de endereço", async ({ page }) => {
  // O Safari recusa quando são muitas em pouco tempo.
  await page.goto("/fila");
  await expect(fichas(page)).toHaveCount(2);
  await page.evaluate(`history.replaceState = () => { throw new DOMException("muitas", "SecurityError") }`);
  await busca(page).pressSequentially("teclado");
  await expect(fichas(page)).toHaveCount(1);
  await expect(busca(page)).toHaveValue("teclado");
});

test("o aviso de desatualizada aparece mesmo com a fila rolada", async ({ page }) => {
  await page.clock.install();
  await page.route("**/chamados", (rota) => rota.fulfill({ json: Array.from({ length: 50 }, (_, i) => chamado(50 - i)) }));
  await page.goto("/fila");
  await fichas(page).last().scrollIntoViewIfNeeded();
  await page.unroute("**/chamados");
  await page.route("**/chamados", (rota) => rota.abort());
  await page.clock.runFor(15_000);
  await expect(page.getByRole("status")).toContainText("Não foi possível atualizar");
  await expect(page.getByRole("status")).toBeInViewport();
});

test("tentar de novo durante uma consulta automática mostra que está ocupado", async ({ page }) => {
  await page.clock.install();
  await page.route("**/chamados", (rota) => rota.abort());
  await page.goto("/fila");
  const tentar = page.getByRole("button", { name: "Tentar de novo" });
  await expect(tentar).toBeVisible();
  await page.unroute("**/chamados");
  const consulta = page.waitForRequest("**/chamados");
  await page.route("**/chamados", () => undefined);
  await page.clock.runFor(15_000);
  await consulta;
  await tentar.click();
  await expect(tentar).toHaveAttribute("aria-disabled", "true");
});

test("um 404 passageiro não faz a fila parar de se atualizar", async ({ page }) => {
  await page.clock.install();
  await page.goto("/fila");
  await expect(fichas(page)).toHaveCount(2);
  await page.route("**/chamados", (rota) => rota.fulfill({ status: 404, body: "" }));
  await page.clock.runFor(15_000);
  await expect(page.getByRole("status")).toContainText("Não foi possível atualizar");
  await page.unroute("**/chamados");
  await page.clock.runFor(15_000);
  await expect(page.getByRole("status")).toBeEmpty();
});

test("cada situação lembra quantas fichas mostrava", async ({ page }) => {
  const muitos = Array.from({ length: 240 }, (_, i) => chamado(240 - i, undefined, i % 2 ? "aberto" : "fechado"));
  await page.route("**/chamados", (rota) => rota.fulfill({ json: muitos }));
  await page.goto("/fila");
  await page.getByRole("button", { name: "Mostrar mais" }).click();
  await divisoria(page, "Fechados").click();
  await expect(fichas(page)).toHaveCount(50);
  await page.getByRole("button", { name: "Mostrar mais" }).click();
  await expect(fichas(page)).toHaveCount(100);
  await page.goBack();
  await expect(divisoria(page, "Abertos")).toHaveAttribute("aria-current", "page");
  await expect(fichas(page)).toHaveCount(100);
});
