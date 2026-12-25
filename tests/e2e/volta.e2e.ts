import { expect, test, type Page } from "@playwright/test";
import { comSessao, entrar, titulo } from "./ajuda";

const fichas = (page: Page) => page.getByRole("list", { name: "Chamados" }).getByRole("link");
const altura = (page: Page) => page.evaluate<number>("scrollY");

// Responde com 120 chamados abertos. Depois de `atrasar`, a resposta não chega mais.
async function filaLonga(page: Page) {
  let atrasada = false;
  const muitos = Array.from({ length: 120 }, (_, i) => ({
    id: 120 - i,
    titulo: `Chamado de teste ${120 - i}`,
    descricao: "Descrição",
    status: "aberto",
    dataCriacao: "2026-12-22T12:14:00.000Z",
    usuario: { id: 1, nome: "Ana" },
  }));
  await page.route("**/chamados", (rota) => (atrasada ? undefined : rota.fulfill({ json: muitos })));
  return { atrasar: () => (atrasada = true) };
}

test("voltar de um chamado mostra a fila no mesmo ponto, sem esperar a API", async ({ page }) => {
  await comSessao(page, "caio");
  const { atrasar } = await filaLonga(page);
  await page.goto("/fila");
  await page.getByRole("button", { name: "Mostrar mais" }).click();
  const octogesima = fichas(page).nth(79);
  // Na beira da janela, o próprio Playwright rolaria a página para clicar.
  await octogesima.evaluate((ficha) => ficha.scrollIntoView({ block: "center" }));
  const antes = await altura(page);
  expect(antes).toBeGreaterThan(1000);
  atrasar();
  await octogesima.click();
  await expect(titulo(page, "Ordem de serviço nº 0041")).toBeVisible();
  expect(await altura(page)).toBe(0);
  await page.goBack();
  await expect(fichas(page)).toHaveCount(100);
  await expect.poll(async () => Math.abs((await altura(page)) - antes)).toBeLessThanOrEqual(5);
  await expect(octogesima).toBeFocused();
});

test("“Voltar para a fila” retorna à mesma busca, com o foco no chamado que foi aberto", async ({ page }) => {
  await comSessao(page, "caio");
  await page.goto("/fila?busca=teclado");
  await fichas(page).first().click();
  await expect(titulo(page, "Ordem de serviço nº 0003")).toBeFocused();
  await page.getByRole("link", { name: "Voltar para a fila" }).click();
  await expect(page).toHaveURL("/fila?busca=teclado");
  await expect(fichas(page).first()).toBeFocused();
});

test("em um chamado aberto direto pelo endereço, volta para a tela inicial", async ({ page }) => {
  await comSessao(page, "caio");
  await page.goto("/ficha/1");
  await page.getByRole("link", { name: "Voltar para a fila" }).click();
  await expect(page).toHaveURL("/fila");
  await expect(titulo(page, "Fila")).toBeFocused();
});

test("vindo de outra tela, volta para a fila, e não para ela", async ({ page }) => {
  await comSessao(page, "renata");
  await page.goto("/fila");
  await fichas(page).first().click();
  await page.getByRole("link", { name: "Contas" }).click();
  await page.goBack();
  await page.goBack();
  await page.goForward();
  await expect(titulo(page, "Ordem de serviço nº 0004")).toBeVisible();
  await page.getByRole("link", { name: "Voltar para a fila" }).click();
  await expect(page).toHaveURL("/fila");
});

test("quem entra depois não vê nada de quem saiu", async ({ page }) => {
  await page.goto("/entrar");
  await entrar(page, "renata");
  await fichas(page).first().click();
  await expect(page.getByText("Só de manhã.")).toBeVisible();
  await page.getByRole("link", { name: "Trocar senha" }).click();
  await page.getByRole("button", { name: "Sair" }).click();
  await expect(titulo(page, "Entrar")).toBeVisible();
  await entrar(page, "ana");
  let liberar = () => {};
  const liberada = new Promise<void>((pronto) => (liberar = pronto));
  await page.route("**/chamados/4", async (rota) => {
    await liberada;
    await rota.continue();
  });
  await page.goBack();
  await expect(titulo(page, "Ordem de serviço nº 0004")).toBeVisible();
  await expect(page.getByText("Só de manhã.")).toHaveCount(0);
  liberar();
  await expect(page.getByText("Este chamado não existe ou não é seu")).toBeVisible();
});

test("se outra pessoa entrar em outra aba, o que estava aberto some", async ({ page }) => {
  await comSessao(page, "ana");
  await page.goto("/ficha/1");
  await expect(page.getByText("Já troquei o papel")).toBeVisible();
  await page.route("**/chamados/1", () => undefined);
  await comSessao(page, "elisa");
  await page.evaluate(`document.dispatchEvent(new Event("visibilitychange"))`);
  await expect(page.getByText("Elisa", { exact: true })).toBeVisible();
  await expect(page.getByText("Já troquei o papel")).toHaveCount(0);
});

test("clique duplo em voltar não abre o chamado que ficou sob o mouse", async ({ page }) => {
  await comSessao(page, "caio");
  await filaLonga(page);
  await page.goto("/fila");
  await fichas(page).nth(30).click();
  // Este chamado só existe na fila simulada. A folha se centraliza ao saber disso, e o link vai junto.
  await expect(page.getByText("Este chamado não existe ou não é seu")).toBeVisible();
  const link = (await page.getByRole("link", { name: "Voltar para a fila" }).boundingBox())!;
  await page.mouse.click(link.x + 40, link.y + 10, { clickCount: 2, delay: 60 });
  await expect(fichas(page)).toHaveCount(50);
  // Dá tempo de um segundo clique indevido trocar a tela.
  await page.waitForTimeout(300);
  await expect(page).toHaveURL("/fila");
});

test("pedir para voltar duas vezes seguidas volta uma tela só", async ({ page }) => {
  await comSessao(page, "caio");
  await page.goto("/senha");
  await page.getByRole("link", { name: "Fila" }).click();
  await fichas(page).first().click();
  await page
    .getByRole("link", { name: "Voltar para a fila" })
    .evaluate((link: { click(): void }) => [link.click(), link.click()]);
  await expect(titulo(page, "Fila")).toBeVisible();
  await page.waitForTimeout(300);
  await expect(page).toHaveURL("/fila");
});
