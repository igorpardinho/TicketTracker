import { expect, test, type Page } from "@playwright/test";
import { comSessao, larguraQueSobra, titulo } from "./ajuda";

const contas = (page: Page) => page.getByRole("list", { name: "Contas" }).getByRole("listitem");
const conta = (page: Page, email: string) => contas(page).filter({ hasText: email });

test("lista cada conta com nome, e-mail, perfil e situação", async ({ page }) => {
  await comSessao(page, "renata");
  await page.goto("/contas");
  await expect(contas(page)).toHaveCount(6);
  for (const texto of ["Ana", "Solicitante", "Ativa"]) await expect(conta(page, "ana@empresa.com")).toContainText(texto);
  await expect(conta(page, "caio@empresa.com")).toContainText("Atendente");
  await expect(conta(page, "renata@empresa.com")).toContainText("Administrador");
  await expect(conta(page, "davi@empresa.com")).toContainText("Desativada");
});

test("na própria linha, só há o atalho para trocar a senha", async ({ page }) => {
  await comSessao(page, "renata");
  await page.goto("/contas");
  const minha = conta(page, "renata@empresa.com");
  await expect(minha).toContainText("Você");
  await expect(minha.getByRole("button")).toHaveCount(0);
  await minha.getByRole("link", { name: "Trocar minha senha" }).click();
  await expect(page).toHaveURL("/senha");
});

test("se a primeira busca falhar, explica e deixa tentar de novo", async ({ page }) => {
  await comSessao(page, "renata");
  await page.route("**/usuarios", (rota) => rota.fulfill({ status: 500, json: { erro: "Erro interno" } }));
  await page.goto("/contas");
  await expect(page.getByRole("alert")).toHaveText("O servidor não conseguiu responder. Tente de novo");
  await page.unroute("**/usuarios");
  await page.getByRole("button", { name: "Tentar de novo" }).click();
  await expect(contas(page)).toHaveCount(6);
});

test("se a rede cair, a lista continua na tela", async ({ page }) => {
  await page.clock.install();
  await comSessao(page, "renata");
  await page.goto("/contas");
  await expect(contas(page)).toHaveCount(6);
  await page.route("**/usuarios", (rota) => rota.abort());
  await page.clock.runFor(15_000);
  await expect(page.getByText("Não foi possível atualizar")).toBeVisible();
  await expect(contas(page)).toHaveCount(6);
});

for (const [quem, inicial] of [["ana", "Meus chamados"], ["caio", "Fila"]] as const) {
  test(`${quem} não abre as contas, nem as pede à API`, async ({ page }) => {
    await comSessao(page, quem);
    let pedidos = 0;
    page.on("request", (pedido) => (pedidos += pedido.url().endsWith("/usuarios") ? 1 : 0));
    await page.goto("/contas");
    await expect(titulo(page, inicial)).toBeVisible();
    expect(pedidos).toBe(0);
  });
}

test("mostra o nome como texto e cabe em um celular", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await comSessao(page, "renata");
  const email = `${"x".repeat(243)}@empresa.com`;
  await page.route("**/usuarios", (rota) =>
    rota.fulfill({ json: [{ id: 900, nome: "<b>Lia</b>", email, perfil: "atendente", ativo: true }] }),
  );
  await page.goto("/contas");
  await expect(contas(page)).toContainText("<b>Lia</b>");
  await expect(contas(page)).toContainText(email);
  expect(await larguraQueSobra(page)).toBe(0);
});
