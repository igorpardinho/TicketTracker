import { expect, test, type Page } from "@playwright/test";
import { anotarAnimacoes, botaoEntrar, comSessao, preencher, titulo } from "./ajuda";

const fichas = (page: Page) => page.getByRole("list", { name: "Chamados" }).getByRole("link");
const link = (page: Page, nome: string) => page.getByRole("link", { name: nome, exact: true });
const TELA = { elemento: "main", propriedades: ["opacity", "translate"] };
const LISTA = { elemento: "ul", propriedades: ["opacity", "translate"] };

test("pelo menu, a tela nova surge; direto pelo endereço, não", async ({ page }) => {
  const animadas = await anotarAnimacoes(page);
  await comSessao(page, "renata");
  await page.goto("/fila");
  await expect(fichas(page)).toHaveCount(2);
  expect(await animadas()).toEqual([]);
  await link(page, "Contas").click();
  await expect(titulo(page, "Contas")).toBeFocused();
  expect(await animadas()).toEqual([TELA]);
  await page.goBack();
  await expect(titulo(page, "Fila")).toBeVisible();
  expect(await animadas()).toEqual([TELA, TELA]);
});

test("ao entrar, a primeira tela surge", async ({ page }) => {
  const animadas = await anotarAnimacoes(page);
  await page.goto("/entrar");
  await preencher(page, "caio");
  await botaoEntrar(page).click();
  await expect(titulo(page, "Fila")).toBeFocused();
  expect(await animadas()).toEqual([TELA]);
});

test("da fila para a ficha, só a ficha se move", async ({ page }) => {
  const animadas = await anotarAnimacoes(page);
  await comSessao(page, "caio");
  await page.goto("/fila");
  await fichas(page).first().click();
  await expect(titulo(page, "Ordem de serviço nº 0004")).toBeFocused();
  await page.getByRole("link", { name: "Voltar para a fila" }).click();
  await expect(fichas(page).first()).toBeFocused();
  expect(await animadas()).toEqual([]);
});

test("ao trocar de divisória, a lista surge; ao buscar, não", async ({ page }) => {
  const animadas = await anotarAnimacoes(page);
  await comSessao(page, "caio");
  await page.goto("/fila");
  await page.getByRole("link", { name: /^Em andamento/ }).click();
  await expect(page).toHaveURL(/situacao=em_andamento/);
  await expect(fichas(page).first()).toBeVisible();
  await expect.poll(animadas).toEqual([LISTA]);
  await page.getByRole("searchbox").fill("monitor");
  await expect(page.getByText(/^\d+ resultados? em todas/)).toBeVisible();
  expect(await animadas()).toEqual([LISTA]);
});

test("com movimento reduzido, telas e listas trocam na hora", async ({ page }) => {
  const animadas = await anotarAnimacoes(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await comSessao(page, "renata");
  await page.goto("/fila");
  await page.getByRole("link", { name: /^Em andamento/ }).click();
  await expect(page).toHaveURL(/situacao=em_andamento/);
  await link(page, "Contas").click();
  await expect(titulo(page, "Contas")).toBeFocused();
  expect(await animadas()).toEqual([]);
});
