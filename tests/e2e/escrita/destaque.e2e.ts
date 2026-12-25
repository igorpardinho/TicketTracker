import { expect, test, type Page } from "@playwright/test";
import { comSessao, titulo } from "../ajuda";

// O canhoto preso ao formulário. É só visual, então fica fora do leitor de tela.
const preso = (page: Page) => page.getByRole("main").locator("[aria-hidden=true]", { hasText: "Canhoto nº" });
const botao = (page: Page) => page.getByRole("button", { name: "Abrir chamado" });
const canhoto = (page: Page, nome: string) =>
  page.getByRole("list", { name: "Meus chamados" }).getByRole("link", { name: nome });

type Anotado = { soltos: string[]; trocas: { antes: string[]; depois: string[] }[] };

// Anota o que se move por código e quem participa de cada transição. Com `duracao`, o movimento leva esse tempo.
async function anotar(page: Page, duracao?: number) {
  await page.addInitScript(`{
    window.anotado = { soltos: [], trocas: [] };
    const animar = Element.prototype.animate;
    Element.prototype.animate = function (quadros, opcoes) {
      anotado.soltos.push(this.textContent);
      return animar.call(this, quadros, ${duracao ? `{ ...opcoes, duration: ${duracao} }` : "opcoes"});
    };
    const original = document.startViewTransition;
    const nomeados = () => [...document.querySelectorAll("body *")]
      .filter((e) => getComputedStyle(e).viewTransitionName !== "none")
      .map((e) => e.getAttribute("href") ?? e.textContent);
    if (original) document.startViewTransition = (mudar) => original.call(document, async () => {
      const antes = nomeados();
      await mudar();
      anotado.trocas.push({ antes, depois: nomeados() });
    });
  }`);
  return () => page.evaluate<Anotado>("anotado");
}

async function preencherChamado(page: Page, nome: string, descricao = "Descrição do teste") {
  await page.getByLabel("Problema").fill(nome);
  await page.getByLabel("Descrição").fill(descricao);
}

// Segura a resposta do envio até o teste liberar.
async function segurarEnvio(page: Page) {
  let liberar = () => {};
  const liberada = new Promise<void>((pronto) => (liberar = pronto));
  await page.route("**/chamados", async (rota) => {
    if (rota.request().method() !== "POST") return rota.fallback();
    const response = await rota.fetch();
    await liberada;
    await rota.fulfill({ response });
  });
  return () => liberar();
}

test.beforeEach(({ page }) => comSessao(page, "ana"));

test("o canhoto em branco faz parte da folha, fora do teclado", async ({ page }) => {
  await page.goto("/abrir");
  await expect(preso(page)).toBeVisible();
  await expect(preso(page)).toHaveText("Canhoto nº");
  await expect(preso(page).locator("a, button, input, [tabindex]")).toHaveCount(0);
});

test("só se destaca quando a API confirma, já com o número", async ({ page }) => {
  const anotado = await anotar(page, 1_000);
  await page.goto("/abrir");
  const liberar = await segurarEnvio(page);
  await preencherChamado(page, "Destaque com espera");
  await botao(page).click();
  await expect(botao(page)).toHaveAttribute("aria-disabled", "true");
  await page.waitForTimeout(300);
  await expect(preso(page)).toHaveText("Canhoto nº");
  expect((await anotado()).soltos).toEqual([]);
  liberar();
  await expect(preso(page)).toContainText(/\d{4}.*Destaque com espera.*Aberto/);
  // Até a tela trocar, os campos ficam como estavam, e o botão não envia de novo.
  await expect(page.getByLabel("Problema")).toHaveValue("Destaque com espera");
  await expect(botao(page)).toHaveAttribute("aria-disabled", "true");
  await expect(canhoto(page, "Destaque com espera")).toBeFocused();
  expect((await anotado()).soltos).toHaveLength(1);
});

test("se a API recusar, o canhoto continua preso e em branco", async ({ page }) => {
  const anotado = await anotar(page);
  await page.goto("/abrir");
  await page.route("**/chamados", (rota) =>
    rota.request().method() === "POST" ? rota.fulfill({ status: 500, json: { erro: "Erro interno" } }) : rota.fallback(),
  );
  await preencherChamado(page, "Destaque recusado");
  await botao(page).click();
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(preso(page)).toHaveText("Canhoto nº");
  expect((await anotado()).soltos).toEqual([]);
});

test("vai do formulário para o lugar dele na pilha", async ({ page }) => {
  const anotado = await anotar(page);
  await page.goto("/abrir");
  await preencherChamado(page, "Destaque até a pilha");
  await botao(page).click();
  await expect(canhoto(page, "Destaque até a pilha")).toBeFocused();
  const { trocas } = await anotado();
  expect(trocas).toHaveLength(1);
  expect(trocas[0]!.antes).toEqual([expect.stringContaining("Destaque até a pilha")]);
  expect(trocas[0]!.depois).toEqual([await canhoto(page, "Destaque até a pilha").getAttribute("href")]);
});

test("quem sai da tela durante o destaque não é levado à pilha", async ({ page }) => {
  await anotar(page, 800);
  await page.goto("/abrir");
  await preencherChamado(page, "Destaque interrompido");
  await botao(page).click();
  await expect(preso(page)).toContainText("Destaque interrompido");
  await page.getByRole("link", { name: "Trocar senha" }).click();
  await expect(titulo(page, "Trocar senha")).toBeVisible();
  await page.waitForTimeout(1_100);
  await expect(page).toHaveURL("/senha");
  await page.getByRole("link", { name: "Abrir chamado" }).click();
  await expect(page.getByLabel("Problema")).toHaveValue("");
});

test("com movimento reduzido, chega à pilha sem animação", async ({ page }) => {
  const anotado = await anotar(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/abrir");
  await preencherChamado(page, "Destaque sem movimento");
  await botao(page).click();
  await expect(canhoto(page, "Destaque sem movimento")).toBeFocused();
  await expect(page.getByText(/^Chamado nº \d{4,} aberto\.$/)).toBeVisible();
  expect(await anotado()).toEqual({ soltos: [], trocas: [] });
});

test("em um navegador sem transições, o canhoto se destaca e a tela troca na hora", async ({ page }) => {
  await page.addInitScript("delete Document.prototype.startViewTransition");
  const anotado = await anotar(page);
  await page.goto("/abrir");
  await preencherChamado(page, "Destaque sem transição");
  await botao(page).click();
  await expect(canhoto(page, "Destaque sem transição")).toBeFocused();
  expect((await anotado()).soltos).toHaveLength(1);
});

test("fora da vista, o canhoto não se move, e a tela troca direto", async ({ page }) => {
  const anotado = await anotar(page);
  await page.setViewportSize({ width: 390, height: 420 });
  await page.goto("/abrir");
  await preencherChamado(page, "Destaque fora da vista", "Uma linha.\n".repeat(12));
  await page.getByLabel("Problema").press("Enter");
  await expect(canhoto(page, "Destaque fora da vista")).toBeFocused();
  expect((await anotado()).soltos).toEqual([]);
});
