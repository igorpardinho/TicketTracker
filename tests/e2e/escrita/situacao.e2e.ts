import { expect, test, type Page } from "@playwright/test";
import { abrirChamado, chamarComo, comSessao, puxarVia, titulo } from "../ajuda";

const branca = (page: Page) => page.getByRole("region", { name: /^(Via do solicitante|Ordem de serviço)$/ });
// O carimbo no campo "Situação" do formulário.
const carimbo = (page: Page) => branca(page).getByRole("definition").last();
const botao = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
// A cópia do botão que voa até o campo.
const voo = (page: Page) => page.locator("[data-voo]");

const FECHADO = "Este chamado foi fechado e não recebe comentários.";
const CONFIRMAR = "Confirmar: é definitivo";

async function abrirComo(page: Page, nome: string, id: number) {
  await comSessao(page, nome);
  await page.goto(`/ficha/${id}`);
  await expect(branca(page).getByText("Descrição do teste")).toBeVisible();
}

// Segura a resposta da mudança de situação até o teste liberar.
async function segurarMudanca(page: Page) {
  let liberar = () => {};
  const liberada = new Promise<void>((pronto) => (liberar = pronto));
  await page.route("**/status", async (rota) => {
    await liberada;
    await rota.continue();
  });
  return () => liberar();
}

test("a equipe atende um chamado até fechar", async ({ page }) => {
  await abrirComo(page, "caio", await abrirChamado("Atender"));
  for (const [acao, situacao] of [
    ["Começar atendimento", "Em andamento"],
    ["Marcar como resolvido", "Resolvido"],
    ["Reabrir", "Aberto"],
    ["Começar atendimento", "Em andamento"],
    ["Marcar como resolvido", "Resolvido"],
  ] as const) {
    await botao(page, acao).click();
    await expect(carimbo(page)).toHaveText(situacao);
    await expect(page.locator("[aria-live]", { hasText: `Situação: ${situacao}` })).toBeVisible();
  }
  await botao(page, "Fechar chamado").click();
  // O segundo clique é outro, e não o fim de um clique duplo.
  await page.waitForTimeout(600);
  await botao(page, CONFIRMAR).click();
  await expect(carimbo(page)).toHaveText("Fechado");
  await expect(page.getByText(FECHADO)).toBeVisible();
  await expect(branca(page).getByRole("button")).toHaveCount(0);
});

test("o carimbo voa e espera, mas só bate quando a API confirma", async ({ page }) => {
  await abrirComo(page, "caio", await abrirChamado("Espera"));
  const liberar = await segurarMudanca(page);
  await botao(page, "Começar atendimento").click();
  await expect(voo(page)).toHaveCount(1);
  await page.waitForTimeout(500);
  await expect(voo(page)).toHaveCount(1);
  await expect(carimbo(page)).toHaveText("Aberto");
  await expect(botao(page, "Começar atendimento")).toHaveAttribute("aria-disabled", "true");
  liberar();
  await expect(carimbo(page)).toHaveText("Em andamento");
  await expect(voo(page)).toHaveCount(0);
});

test("se outra pessoa mudou antes, não carimba e mostra o motivo", async ({ page }) => {
  const id = await abrirChamado("Conflito");
  await abrirComo(page, "caio", id);
  await chamarComo("renata", "patch", `/chamados/${id}/status`, { status: "em_andamento" });
  await chamarComo("renata", "patch", `/chamados/${id}/status`, { status: "resolvido" });
  await botao(page, "Começar atendimento").click();
  await expect(page.getByRole("alert")).toContainText("não pode passar para");
  await expect(carimbo(page)).toHaveText("Resolvido");
  await expect(botao(page, "Reabrir")).toBeVisible();
  await expect(voo(page)).toHaveCount(0);
});

test("sem rede, a situação fica igual e dá para tentar de novo", async ({ page }) => {
  await abrirComo(page, "caio", await abrirChamado("Sem rede"));
  await page.route("**/status", (rota) => rota.abort());
  await botao(page, "Começar atendimento").click();
  await expect(page.getByRole("alert")).toHaveText(
    "O servidor não confirmou a mudança. Confira a situação antes de tentar de novo",
  );
  await expect(carimbo(page)).toHaveText("Aberto");
  await expect(voo(page)).toHaveCount(0);
  await page.unroute("**/status");
  await botao(page, "Começar atendimento").click();
  await expect(carimbo(page)).toHaveText("Em andamento");
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("fechar pede confirmação, que dá para desfazer", async ({ page }) => {
  await abrirComo(page, "caio", await abrirChamado("Confirmação", "resolvido"));
  for (const desfazer of [
    () => page.keyboard.press("Escape"),
    () => titulo(page, "Ordem de serviço").click(),
    () => page.keyboard.press("Tab"),
  ]) {
    await botao(page, "Fechar chamado").click();
    await expect(botao(page, CONFIRMAR)).toBeVisible();
    await desfazer();
    await expect(botao(page, "Fechar chamado")).toBeVisible();
    await page.waitForTimeout(600);
  }
  await expect(carimbo(page)).toHaveText("Resolvido");
});

test("a atualização automática não desfaz a confirmação pedida", async ({ page }) => {
  await page.clock.install();
  await abrirComo(page, "caio", await abrirChamado("Confirmação e atualização", "resolvido"));
  await botao(page, "Fechar chamado").click();
  await expect(botao(page, CONFIRMAR)).toBeVisible();
  const consulta = page.waitForResponse("**/comentarios");
  await page.clock.runFor(15_000);
  await (await consulta).finished();
  // Dá tempo de a tela aplicar a resposta.
  await page.waitForTimeout(300);
  await expect(botao(page, CONFIRMAR)).toBeVisible();
});

test("clique duplo ou Enter segurado não fecham o chamado", async ({ page }) => {
  await abrirComo(page, "caio", await abrirChamado("Sem querer", "resolvido"));
  let mudancas = 0;
  page.on("request", (pedido) => (mudancas += pedido.method() === "PATCH" ? 1 : 0));
  await botao(page, "Fechar chamado").dblclick();
  await expect(botao(page, CONFIRMAR)).toBeVisible();
  await page.keyboard.press("Escape");
  await botao(page, "Fechar chamado").focus();
  for (let i = 0; i < 5; i++) await page.keyboard.down("Enter");
  await page.keyboard.up("Enter");
  await expect(botao(page, CONFIRMAR)).toBeVisible();
  await page.waitForTimeout(200);
  expect(mudancas).toBe(0);
});

test("pelo teclado, o foco acompanha as mudanças até o fim", async ({ page }) => {
  await abrirComo(page, "caio", await abrirChamado("Teclado"));
  await botao(page, "Começar atendimento").focus();
  await page.keyboard.press("Enter");
  await expect(botao(page, "Marcar como resolvido")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(botao(page, "Fechar chamado")).toBeFocused();
  await expect(botao(page, "Fechar chamado")).toHaveAttribute("aria-disabled", "false");
  await page.keyboard.press("Enter");
  await expect(botao(page, CONFIRMAR)).toBeFocused();
  // A confirmação só vale um instante depois de pedida.
  await page.waitForTimeout(600);
  await page.keyboard.press("Enter");
  await expect(page.getByText(FECHADO)).toBeFocused();
});

test("com movimento reduzido, o carimbo muda na hora", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await abrirComo(page, "caio", await abrirChamado("Calmo"));
  const liberar = await segurarMudanca(page);
  await botao(page, "Começar atendimento").click();
  await expect(botao(page, "Começar atendimento")).toHaveAttribute("aria-disabled", "true");
  await expect(voo(page)).toHaveCount(0);
  liberar();
  await expect(carimbo(page)).toHaveText("Em andamento");
  expect(await page.evaluate<number>("document.getAnimations().length")).toBe(0);
});

test("com o campo fora da janela, não há voo, e a mudança aparece junto aos botões", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 500 });
  const id = await abrirChamado("Longe");
  await chamarComo("ana", "post", `/chamados/${id}/comentarios`, { texto: "linha\n".repeat(40) });
  await abrirComo(page, "caio", id);
  const liberar = await segurarMudanca(page);
  await botao(page, "Começar atendimento").click();
  await expect(botao(page, "Começar atendimento")).toHaveAttribute("aria-disabled", "true");
  await expect(voo(page)).toHaveCount(0);
  liberar();
  await expect(page.getByText("Situação: Em andamento")).toBeInViewport();
});

test("a fila já mostra a mudança ao voltar, sem esperar a API", async ({ page }) => {
  await comSessao(page, "caio");
  const id = await abrirChamado("Volta carimbado");
  await page.goto("/fila");
  const ficha = page.getByRole("link", { name: "Volta carimbado" });
  await ficha.click();
  await botao(page, "Começar atendimento").click();
  await expect(carimbo(page)).toHaveText("Em andamento");
  await page.route("**/chamados", () => undefined);
  await page.goBack();
  await expect(titulo(page, "Fila")).toBeFocused();
  await expect(ficha).toHaveCount(0);
  await page.getByRole("navigation", { name: "Situação" }).getByRole("link", { name: "Em andamento" }).click();
  await expect(page.locator(`a[href="/ficha/${id}"]`)).toBeVisible();
});

test("o solicitante não tem botões de situação", async ({ page }) => {
  await abrirComo(page, "ana", await abrirChamado("Só leitura"));
  await expect(page.getByRole("main").getByRole("button")).toHaveText(["Responder"]);
});

test("pelo teclado, reabrir leva o foco à ação seguinte", async ({ page }) => {
  await abrirComo(page, "caio", await abrirChamado("Reabrir no teclado", "resolvido"));
  await botao(page, "Reabrir").press("Enter");
  await expect(carimbo(page)).toHaveText("Aberto");
  await expect(botao(page, "Começar atendimento")).toBeFocused();
});

test("dois toques rápidos não fecham, mesmo que o navegador os conte como cliques separados", async ({ page }) => {
  await abrirComo(page, "caio", await abrirChamado("Dois toques", "resolvido"));
  let mudancas = 0;
  page.on("request", (pedido) => (mudancas += pedido.method() === "PATCH" ? 1 : 0));
  await page.evaluate(`(async () => {
    const botao = [...document.querySelectorAll("button")].find((b) => b.textContent.includes("Fechar chamado"));
    const tocar = () => botao.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
    tocar();
    await new Promise((pronto) => setTimeout(pronto, 150));
    tocar();
  })()`);
  await expect(botao(page, CONFIRMAR)).toBeVisible();
  await page.waitForTimeout(500);
  expect(mudancas).toBe(0);
  await botao(page, CONFIRMAR).click();
  await expect(carimbo(page)).toHaveText("Fechado");
});

test("se outra pessoa muda a situação, a confirmação de fechar volta ao começo", async ({ page }) => {
  await page.clock.install();
  const id = await abrirChamado("Confirmação velha", "resolvido");
  await abrirComo(page, "caio", id);
  await botao(page, "Fechar chamado").click();
  await expect(botao(page, CONFIRMAR)).toBeVisible();
  await chamarComo("renata", "patch", `/chamados/${id}/status`, { status: "aberto" });
  await page.clock.runFor(15_000);
  await expect(carimbo(page)).toHaveText("Aberto");
  await chamarComo("renata", "patch", `/chamados/${id}/status`, { status: "em_andamento" });
  await chamarComo("renata", "patch", `/chamados/${id}/status`, { status: "resolvido" });
  await page.clock.runFor(15_000);
  await expect(carimbo(page)).toHaveText("Resolvido");
  await expect(botao(page, "Fechar chamado")).toBeVisible();
});

test("o carimbo no ar não fica sobre a fila, e a mudança vale mesmo assim", async ({ page }) => {
  await comSessao(page, "caio");
  const id = await abrirChamado("Saiu no meio");
  await page.goto("/fila");
  await page.getByRole("link", { name: "Saiu no meio" }).click();
  const liberar = await segurarMudanca(page);
  await botao(page, "Começar atendimento").click();
  await expect(voo(page)).toHaveCount(1);
  await page.getByRole("link", { name: "Voltar para a fila" }).click();
  await expect(titulo(page, "Fila")).toBeVisible();
  await expect(voo(page)).toHaveCount(0);
  await page.route("**/chamados", () => undefined);
  liberar();
  await page.getByRole("navigation", { name: "Situação" }).getByRole("link", { name: "Em andamento" }).click();
  await expect(page.locator(`a[href="/ficha/${id}"]`)).toBeVisible();
});

test("o carimbo que espera acompanha a folha quando ela anda", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await abrirComo(page, "caio", await abrirChamado("Folha andou"));
  const liberar = await segurarMudanca(page);
  await botao(page, "Começar atendimento").click();
  await expect(voo(page)).toHaveCount(1);
  await page.waitForTimeout(400);
  const meio = async (alvo: ReturnType<typeof voo>) => {
    const caixa = (await alvo.boundingBox())!;
    return caixa.x + caixa.width / 2;
  };
  const antes = await meio(carimbo(page));
  await puxarVia(page);
  await page.waitForTimeout(900);
  expect(antes - (await meio(carimbo(page)))).toBeGreaterThan(100);
  expect(Math.abs((await meio(voo(page))) - (await meio(carimbo(page))))).toBeLessThan(5);
  liberar();
  await expect(carimbo(page)).toHaveText("Em andamento");
});
