import { expect, test, type Page } from "@playwright/test";
import { comSessao, titulo } from "./ajuda";

const fichas = (page: Page) => page.getByRole("list", { name: "Chamados" }).getByRole("link");
const canhotos = (page: Page) => page.getByRole("list", { name: "Meus chamados" }).getByRole("link");
const branca = (page: Page) => page.getByRole("region", { name: "Via do solicitante" });

type Troca = { antes: string[]; depois: string[] };

// Anota cada transição e quais elementos participam dela, antes e depois da troca de tela.
async function anotarTransicoes(page: Page) {
  await page.addInitScript(`{
    window.trocas = [];
    const original = document.startViewTransition;
    const nomeados = () => [...document.querySelectorAll("a, section")]
      .filter((e) => getComputedStyle(e).viewTransitionName !== "none")
      .map((e) => e.getAttribute("href") ?? e.getAttribute("aria-label"));
    document.startViewTransition = (mudar) => original.call(document, async () => {
      const antes = nomeados();
      await mudar();
      trocas.push({ antes, depois: nomeados() });
    });
  }`);
  return () => page.evaluate<Troca[]>("trocas");
}

test("a ficha clicada cresce até virar a folha, e volta ao lugar", async ({ page }) => {
  const trocas = await anotarTransicoes(page);
  await comSessao(page, "caio");
  await page.goto("/fila");
  await fichas(page).first().click();
  await expect(titulo(page, "Ordem de serviço nº 0004")).toBeFocused();
  expect(await trocas()).toEqual([{ antes: ["/ficha/4"], depois: ["Via do solicitante"] }]);
  await page.getByRole("link", { name: "Voltar para a fila" }).click();
  await expect(fichas(page).first()).toBeFocused();
  expect((await trocas()).slice(1)).toEqual([{ antes: ["Via do solicitante"], depois: ["/ficha/4"] }]);
  // Acabada a transição, ninguém continua marcado.
  await expect.poll(() => page.evaluate<number>(`[...document.querySelectorAll("a, section")]
    .filter((e) => getComputedStyle(e).viewTransitionName !== "none").length`)).toBe(0);
});

test("o canhoto também cresce até virar a folha, e volta à pilha", async ({ page }) => {
  const trocas = await anotarTransicoes(page);
  await comSessao(page, "ana");
  await page.goto("/canhotos");
  await canhotos(page).first().click();
  await expect(titulo(page, "Ordem de serviço nº 0003")).toBeFocused();
  expect(await trocas()).toEqual([{ antes: ["/ficha/3"], depois: ["Ordem de serviço"] }]);
  await page.getByRole("link", { name: "Voltar para meus chamados" }).click();
  await expect(canhotos(page).first()).toBeFocused();
  expect((await trocas()).slice(1)).toEqual([{ antes: ["Ordem de serviço"], depois: ["/ficha/3"] }]);
});

test("a folha abre preenchida com o que a fila já sabia", async ({ page }) => {
  await comSessao(page, "caio");
  await page.goto("/fila?situacao=em_andamento");
  let liberar = () => {};
  const liberada = new Promise<void>((pronto) => (liberar = pronto));
  await page.route("**/chamados/1", async (rota) => {
    await liberada;
    await rota.continue();
  });
  await fichas(page).first().click();
  for (const texto of ["Impressora do 2º andar", "Já troquei o papel", "Ana", "Em andamento", "Buscando a conversa"]) {
    await expect(branca(page)).toContainText(texto);
  }
  liberar();
  await expect(branca(page).getByRole("listitem")).toHaveCount(2);
  await expect(page.getByText("Buscando a conversa")).toHaveCount(0);
});

test("se o chamado saiu da divisória, a fila aparece sem ele", async ({ page }) => {
  const erros: string[] = [];
  page.on("pageerror", (erro) => erros.push(erro.message));
  await comSessao(page, "caio");
  await page.goto("/fila");
  await fichas(page).first().click();
  // Os testes desta pasta não gravam: a mudança é simulada, e só vale depois de pedida.
  let mudou = false;
  const mudado = {
    id: 4,
    titulo: "Monitor piscando",
    descricao: "Só de manhã.",
    status: "em_andamento",
    dataCriacao: "2026-12-22T12:14:00.000Z",
    usuario: { id: 6, nome: "Elisa" },
  };
  await page.route(/\/chamados\/4(\/status)?$/, (rota) => {
    if (rota.request().method() === "PATCH") mudou = true;
    return mudou ? rota.fulfill({ json: mudado }) : rota.fallback();
  });
  await page.getByRole("button", { name: "Começar atendimento" }).click();
  await expect(page.getByText("Situação: Em andamento")).toBeVisible();
  await page.route("**/chamados", () => undefined);
  await page.goBack();
  await expect(titulo(page, "Fila")).toBeFocused();
  await expect(fichas(page)).toHaveCount(1);
  expect(erros).toEqual([]);
});

test("dois cliques seguidos em fichas diferentes abrem só a primeira", async ({ page }) => {
  await comSessao(page, "caio");
  await page.goto("/fila");
  await expect(fichas(page)).toHaveCount(2);
  await page.evaluate(`document.querySelectorAll("ul a").forEach((ficha) => ficha.click())`);
  await expect(titulo(page, "Ordem de serviço nº 0004")).toBeVisible();
  await page.waitForTimeout(400);
  await expect(page).toHaveURL("/ficha/4");
  await page.goBack();
  await expect(page).toHaveURL("/fila");
  await expect(titulo(page, "Fila")).toBeVisible();
});

test("voltar no meio da transição termina na fila", async ({ page }) => {
  const erros: string[] = [];
  page.on("pageerror", (erro) => erros.push(erro.message));
  await comSessao(page, "caio");
  await page.goto("/fila");
  await fichas(page).first().click();
  await page.evaluate("history.back()");
  await expect(page).toHaveURL("/fila");
  await expect(fichas(page)).toHaveCount(2);
  await page.waitForTimeout(400);
  await expect(titulo(page, "Fila")).toBeVisible();
  expect(erros).toEqual([]);
});

test("a tela nova já aceita cliques durante a transição", async ({ page }) => {
  // Transição bem lenta, para o clique cair no meio dela.
  await page.addInitScript(`addEventListener("DOMContentLoaded", () => {
    const estilo = document.createElement("style");
    estilo.textContent = "::view-transition-group(*), ::view-transition-old(*), ::view-transition-new(*) { animation-duration: 3s !important }";
    document.head.append(estilo);
  })`);
  await comSessao(page, "caio");
  await page.goto("/fila");
  await fichas(page).first().click();
  await expect(titulo(page, "Ordem de serviço nº 0004")).toBeVisible();
  const caixa = (await page.getByRole("button", { name: /a via interna/ }).boundingBox())!;
  await page.mouse.click(caixa.x + 20, caixa.y + 60);
  await expect(page.getByRole("button", { name: "Guardar a via interna" })).toBeVisible({ timeout: 1_500 });
});

test("direto pelo endereço e entre outras telas, não há transição", async ({ page }) => {
  const trocas = await anotarTransicoes(page);
  await comSessao(page, "renata");
  await page.goto("/ficha/4");
  await page.getByRole("link", { name: "Contas" }).click();
  await page.getByRole("link", { name: "Fila", exact: true }).click();
  await expect(fichas(page)).toHaveCount(2);
  expect(await trocas()).toEqual([]);
});

test("com movimento reduzido, a tela troca na hora", async ({ page }) => {
  const trocas = await anotarTransicoes(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await comSessao(page, "caio");
  await page.goto("/fila");
  await fichas(page).first().click();
  await expect(titulo(page, "Ordem de serviço nº 0004")).toBeFocused();
  expect(await trocas()).toEqual([]);
});

test("em um navegador sem transições, a ida e a volta funcionam igual", async ({ page }) => {
  await page.addInitScript("delete Document.prototype.startViewTransition");
  await comSessao(page, "caio");
  await page.goto("/fila");
  await fichas(page).first().click();
  await expect(titulo(page, "Ordem de serviço nº 0004")).toBeFocused();
  await page.getByRole("link", { name: "Voltar para a fila" }).click();
  await expect(fichas(page).first()).toBeFocused();
});

test("com movimento reduzido, o canhoto abre a ficha na hora", async ({ page }) => {
  const trocas = await anotarTransicoes(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await comSessao(page, "ana");
  await page.goto("/canhotos");
  await canhotos(page).first().click();
  await expect(titulo(page, "Ordem de serviço nº 0003")).toBeFocused();
  expect(await trocas()).toEqual([]);
});
