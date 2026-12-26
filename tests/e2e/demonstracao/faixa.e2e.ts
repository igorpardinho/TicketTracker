import { expect, test, type Page } from "@playwright/test";
import { larguraQueSobra, titulo } from "../ajuda";

const ENTRAR = "**/demonstracao/entrar";
const faixa = (page: Page) => page.getByRole("region", { name: "Demonstração" });
const verComo = (page: Page, nome: string) => faixa(page).getByRole("button", { name: nome });

async function entrarComo(page: Page, nome: "Ana, solicitante" | "Caio, atendente" | "Renata, admin") {
  await page.goto("/entrar");
  await page.getByRole("button", { name: nome }).click();
  await expect(faixa(page)).toBeVisible();
}

test("troca de perfil sem perder nada", async ({ page }) => {
  await entrarComo(page, "Ana, solicitante");
  await page.getByRole("link", { name: "Abrir chamado" }).first().click();
  await page.getByLabel("Problema").fill("Projetor sem imagem");
  await page.getByLabel("Descrição").fill("Só aparece a tela azul.");
  await page.getByRole("button", { name: "Abrir chamado" }).click();
  await expect(page).toHaveURL("/canhotos");
  await verComo(page, "Caio").click();
  await expect(page).toHaveURL("/fila");
  await expect(page.getByText("Projetor sem imagem")).toBeVisible();
  await expect(verComo(page, "Caio")).toHaveAttribute("aria-pressed", "true");
});

test("na ficha, continua na mesma ficha se o novo perfil puder vê-la", async ({ page }) => {
  await entrarComo(page, "Caio, atendente");
  await page.getByRole("link", { name: /Monitor piscando/ }).click();
  await expect(titulo(page, /Ordem de serviço/)).toBeVisible();
  const endereco = page.url();
  await verComo(page, "Ana").click();
  await expect(page.getByRole("link", { name: "Voltar para meus chamados" })).toBeVisible();
  await expect(page.getByText("Só de manhã, ao ligar.")).toBeVisible();
  expect(page.url()).toBe(endereco);
});

test("na ficha de outra pessoa, Ana vai para os chamados dela", async ({ page }) => {
  await entrarComo(page, "Caio, atendente");
  await page.getByRole("link", { name: /Sistema de ponto fora do ar/ }).click();
  await expect(titulo(page, /Ordem de serviço/)).toBeVisible();
  await verComo(page, "Ana").click();
  await expect(titulo(page, "Meus chamados")).toBeVisible();
  await expect(page).toHaveURL("/canhotos");
});

test("o perfil atual está marcado e não faz pedido", async ({ page }) => {
  await entrarComo(page, "Caio, atendente");
  await expect(verComo(page, "Caio")).toHaveAttribute("aria-pressed", "true");
  await expect(verComo(page, "Ana")).toHaveAttribute("aria-pressed", "false");
  let pedidos = 0;
  await page.route(ENTRAR, (rota) => {
    pedidos += 1;
    return rota.continue();
  });
  await verComo(page, "Caio").click();
  await page.waitForTimeout(200);
  expect(pedidos).toBe(0);
});

test("durante a troca, um segundo clique não faz outro pedido", async ({ page }) => {
  await entrarComo(page, "Caio, atendente");
  let pedidos = 0;
  const { promise: espera, resolve: soltar } = Promise.withResolvers<void>();
  await page.route(ENTRAR, async (rota) => {
    pedidos += 1;
    await espera;
    await rota.continue();
  });
  await verComo(page, "Ana").click();
  await expect(verComo(page, "Renata")).toBeDisabled();
  await verComo(page, "Renata").dispatchEvent("click");
  soltar();
  await expect(titulo(page, "Meus chamados")).toBeVisible();
  expect(pedidos).toBe(1);
});

test("com uma conta sem botão, nenhum perfil fica marcado, e dá para trocar", async ({ page }) => {
  await entrarComo(page, "Ana, solicitante");
  await page.getByRole("button", { name: "Sair" }).click();
  await page.getByRole("button", { name: "Entrar com e-mail e senha" }).click();
  await page.getByLabel("E-mail").fill("bruno@exemplo.com");
  await page.getByLabel("Senha").fill("demonstracao");
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(verComo(page, "Ana")).toHaveAttribute("aria-pressed", "false");
  await verComo(page, "Ana").click();
  await expect(verComo(page, "Ana")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("Monitor piscando")).toBeVisible();
});

test("diz quanto falta para a visita sumir, em qualquer tela", async ({ page }) => {
  await entrarComo(page, "Renata, admin");
  await expect(faixa(page).getByText(/^Some em 2[34] h$/)).toBeVisible();
  await page.getByRole("link", { name: "Contas" }).click();
  await expect(titulo(page, "Contas")).toBeVisible();
  await expect(faixa(page).getByText(/^Some em 2[34] h$/)).toBeVisible();
});

test("vencido o prazo com a tela aberta, volta para a capa", async ({ page, context }) => {
  await page.clock.install();
  await entrarComo(page, "Ana, solicitante");
  await expect(faixa(page).getByText(/^Some em/)).toBeVisible();
  await context.clearCookies({ name: "sessao" });
  // Sem as consultas da tela, quem percebe é a faixa.
  await page.route(/\/chamados$/, (rota) => rota.abort());
  await page.clock.fastForward("24:01:00");
  await expect(page.getByRole("button", { name: "Ana, solicitante" })).toBeVisible();
});

test("se o perfil foi desativado, diz o motivo e continua como estava", async ({ page }) => {
  await entrarComo(page, "Renata, admin");
  const contas: { id: number; nome: string }[] = await (await page.request.get("/usuarios")).json();
  const caio = contas.find(({ nome }) => nome === "Caio")!;
  expect((await page.request.patch(`/usuarios/${caio.id}/ativo`, { data: { ativo: false } })).ok()).toBe(true);
  await verComo(page, "Caio").click();
  await expect(faixa(page).getByRole("alert")).toContainText("A conta de Caio foi desativada nesta demonstração");
  await expect(verComo(page, "Renata")).toHaveAttribute("aria-pressed", "true");
  await expect(verComo(page, "Ana")).toBeEnabled();
});

test("dá para trocar só com o teclado, com o foco visível", async ({ page }) => {
  await entrarComo(page, "Ana, solicitante");
  await expect(titulo(page, "Meus chamados")).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  while (!(await verComo(page, "Caio").evaluate((botao) => botao === botao.ownerDocument.activeElement))) {
    await page.keyboard.press("Shift+Tab");
  }
  await expect(verComo(page, "Caio")).not.toHaveCSS("outline-style", "none");
  await page.keyboard.press("Enter");
  await expect(titulo(page, "Fila")).toBeFocused();
});

test("cabe em um celular, acima do cabeçalho", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await entrarComo(page, "Caio, atendente");
  await expect(faixa(page).getByText(/^Some em/)).toBeVisible();
  expect(await larguraQueSobra(page)).toBeLessThanOrEqual(0);
  const daFaixa = (await faixa(page).boundingBox())!;
  const doCabecalho = (await page.getByRole("banner").boundingBox())!;
  expect(daFaixa.y + daFaixa.height).toBeLessThanOrEqual(doCabecalho.y + 1);
});
