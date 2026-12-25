import { expect, test, type Page } from "@playwright/test";
import { larguraQueSobra, titulo } from "../ajuda";

const perfil = (page: Page, nome: string) => page.getByRole("button", { name: nome });
const ENTRAR = "**/demonstracao/entrar";
const SITUACAO = /\/demonstracao$/;

async function entrarComo(page: Page, nome: string) {
  await page.goto("/entrar");
  await perfil(page, nome).click();
  await expect(page.getByRole("button", { name: "Sair" })).toBeVisible();
}

test("a capa apresenta os três perfis", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL("/entrar");
  await expect(titulo(page, "TicketTracker")).toBeVisible();
  for (const nome of ["Ana, solicitante", "Caio, atendente", "Renata, admin"]) await expect(perfil(page, nome)).toBeVisible();
  await expect(page.getByRole("link", { name: "Código no GitHub" })).toHaveAttribute("href", /^https:\/\/github\.com\//);
});

for (const [nome, caminho] of [
  ["Ana, solicitante", "/canhotos"],
  ["Caio, atendente", "/fila"],
  ["Renata, admin", "/fila"],
] as const) {
  test(`${nome}: entra com um clique e cai em ${caminho}`, async ({ page }) => {
    await entrarComo(page, nome);
    await expect(page).toHaveURL(caminho);
  });
}

test("abre como Ana e atende como Caio, na mesma visita", async ({ page }) => {
  await entrarComo(page, "Ana, solicitante");
  await page.getByRole("link", { name: "Abrir chamado" }).first().click();
  await page.getByLabel("Problema").fill("Projetor sem imagem");
  await page.getByLabel("Descrição").fill("Só aparece a tela azul.");
  await page.getByRole("button", { name: "Abrir chamado" }).click();
  await expect(page).toHaveURL("/canhotos");
  await page.getByRole("button", { name: "Sair" }).click();
  await expect(page.getByText(/^Sua demonstração continua\. Some em 2[34] h$/)).toBeVisible();
  await perfil(page, "Caio, atendente").click();
  await expect(titulo(page, "Fila")).toBeVisible();
  await expect(page.getByText("Projetor sem imagem")).toBeVisible();
});

test("durante a espera, trava os três botões e explica a demora", async ({ page }) => {
  let pedidos = 0;
  const { promise: espera, resolve: soltar } = Promise.withResolvers<void>();
  await page.route(ENTRAR, async (rota) => {
    pedidos += 1;
    await espera;
    await rota.continue();
  });
  await page.goto("/entrar");
  await perfil(page, "Ana, solicitante").click();
  await expect(perfil(page, "Preparando o seu espaço...")).toBeDisabled();
  await expect(perfil(page, "Caio, atendente")).toBeDisabled();
  // O clique do Playwright esperaria o botão ser liberado.
  await perfil(page, "Caio, atendente").dispatchEvent("click");
  await expect(page.getByText("O primeiro acesso demora um pouco mais")).toBeVisible({ timeout: 6_000 });
  soltar();
  await expect(titulo(page, "Meus chamados")).toBeVisible();
  expect(pedidos).toBe(1);
});

test("se a entrada falha, diz o motivo e libera os botões", async ({ page }) => {
  await page.route(ENTRAR, (rota) => rota.fulfill({ status: 429, headers: { "retry-after": "600" }, json: { erro: "x" } }));
  await page.goto("/entrar");
  await perfil(page, "Caio, atendente").click();
  await expect(page.getByRole("alert")).toHaveText("Muitas tentativas. Tente de novo em 10 minutos");
  await expect(perfil(page, "Caio, atendente")).toBeEnabled();
});

test("cheia no momento do clique, diz que está cheia", async ({ page }) => {
  await page.goto("/entrar");
  await page.route(ENTRAR, (rota) => rota.fulfill({ status: 503, headers: { "retry-after": "600" }, json: { erro: "x" } }));
  await page.route(SITUACAO, (rota) =>
    rota.fulfill({ json: { expiraEm: null, terminou: false, vaga: false, proximaVaga: null } }));
  await perfil(page, "Caio, atendente").click();
  await expect(page.getByText("A demonstração está cheia. Tente de novo mais tarde")).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(perfil(page, "Caio, atendente")).toBeEnabled();
});

test("sem a situação, avisa que pode estar fora do ar e ainda deixa entrar", async ({ page }) => {
  await page.route(SITUACAO, (rota) => rota.abort());
  await page.goto("/entrar");
  await expect(page.getByText("A demonstração pode estar fora do ar")).toBeVisible();
  await perfil(page, "Caio, atendente").click();
  await expect(titulo(page, "Fila")).toBeVisible();
});

test("uma visita nova não mostra o que ficou por enviar na anterior", async ({ page, context }) => {
  await entrarComo(page, "Ana, solicitante");
  await page.getByRole("link", { name: /Monitor piscando/ }).click();
  const resposta = page.getByRole("textbox");
  await resposta.fill("Escrito na visita anterior");
  await context.clearCookies();
  await page.evaluate("document.dispatchEvent(new Event('visibilitychange'))");
  await perfil(page, "Ana, solicitante").click();
  await expect(titulo(page, /Ordem de serviço/)).toBeVisible();
  await expect(resposta).toHaveValue("");
});

test("na mesma visita, o que ficou por enviar continua lá", async ({ page, context }) => {
  await entrarComo(page, "Ana, solicitante");
  await page.getByRole("link", { name: /Monitor piscando/ }).click();
  const resposta = page.getByRole("textbox");
  await resposta.fill("Ainda não enviei");
  await context.clearCookies({ name: "sessao" });
  await page.evaluate("document.dispatchEvent(new Event('visibilitychange'))");
  await expect(page.getByText("Sua demonstração continua")).toBeVisible();
  await perfil(page, "Ana, solicitante").click();
  await expect(resposta).toHaveValue("Ainda não enviei");
});

test("entra com e-mail e senha na própria capa, com uma visita aberta", async ({ page }) => {
  await page.goto("/entrar");
  await page.getByRole("button", { name: "Entrar com e-mail e senha" }).click();
  await page.getByLabel("E-mail").fill("ana@exemplo.com");
  await page.getByLabel("Senha").fill("demonstracao");
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page.getByRole("alert")).toHaveText("Comece por um dos perfis da demonstração");

  await perfil(page, "Caio, atendente").click();
  await page.getByRole("button", { name: "Sair" }).click();
  await page.getByRole("button", { name: "Entrar com e-mail e senha" }).click();
  await page.getByLabel("E-mail").fill("ana@exemplo.com");
  await page.getByLabel("Senha").fill("demonstracao");
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(titulo(page, "Meus chamados")).toBeVisible();
});

test("dá para entrar só com o teclado", async ({ page }) => {
  await page.goto("/entrar");
  await expect(titulo(page, "TicketTracker")).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(perfil(page, "Ana, solicitante")).toBeFocused();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(titulo(page, "Fila")).toBeFocused();
});

test("cabe em um celular", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto("/entrar");
  await page.getByRole("button", { name: "Entrar com e-mail e senha" }).click();
  await expect(page.getByLabel("E-mail")).toBeVisible();
  expect(await larguraQueSobra(page)).toBeLessThanOrEqual(0);
});
