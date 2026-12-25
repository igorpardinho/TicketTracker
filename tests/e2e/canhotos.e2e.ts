import { expect, test, type Page } from "@playwright/test";
import { comSessao, larguraQueSobra, titulo } from "./ajuda";

const canhotos = (page: Page) => page.getByRole("list", { name: "Meus chamados" }).getByRole("link");

const chamado = (id: number, titulo = `Chamado de teste ${id}`, status = "aberto") => ({
  id,
  titulo,
  descricao: "Descrição",
  status,
  dataCriacao: "2026-12-22T12:14:00.000Z",
  usuario: { id: 1, nome: "Ana" },
});

test.beforeEach(({ page }) => comSessao(page, "ana"));

test("mostra só os próprios chamados, do mais novo ao mais antigo", async ({ page }) => {
  await page.goto("/canhotos");
  await expect(canhotos(page)).toHaveCount(2);
  for (const texto of ["0003", "Troca de teclado", "Fechado"]) await expect(canhotos(page).nth(0)).toContainText(texto);
  for (const texto of ["0001", "Impressora do 2º andar", "Em andamento"]) {
    await expect(canhotos(page).nth(1)).toContainText(texto);
  }
  expect(await page.locator("body").innerText()).not.toMatch(/intern|equipe/i);
});

test("o canhoto leva à ficha, e a volta retoma a pilha no mesmo ponto", async ({ page }) => {
  await page.route("**/chamados", (rota) =>
    rota.fulfill({ json: Array.from({ length: 60 }, (_, i) => chamado(60 - i)) }),
  );
  await page.goto("/canhotos");
  const ultimo = canhotos(page).last();
  await ultimo.evaluate((canhoto) => canhoto.scrollIntoView({ block: "center" }));
  const antes = await page.evaluate<number>("scrollY");
  expect(antes).toBeGreaterThan(500);
  await ultimo.click();
  await expect(titulo(page, "Ordem de serviço nº 0001")).toBeFocused();
  await expect(page).toHaveURL("/ficha/1");
  await page.getByRole("link", { name: "Voltar para meus chamados" }).click();
  await expect(ultimo).toBeFocused();
  await expect.poll(async () => Math.abs((await page.evaluate<number>("scrollY")) - antes)).toBeLessThanOrEqual(5);
});

test("a folha abre preenchida com o que a pilha já sabia", async ({ page }) => {
  await page.goto("/canhotos");
  await page.route("**/chamados/1", () => undefined);
  await canhotos(page).nth(1).click();
  const folha = page.getByRole("region", { name: "Ordem de serviço" });
  for (const texto of ["Impressora do 2º andar", "Em andamento", "Buscando a conversa"]) {
    await expect(folha).toContainText(texto);
  }
});

test("a pilha vazia convida a abrir o primeiro chamado", async ({ page }) => {
  await page.route("**/chamados", (rota) => rota.fulfill({ json: [] }));
  await page.goto("/canhotos");
  await expect(page.getByText("Você ainda não abriu nenhum chamado.")).toBeVisible();
  await page.getByRole("link", { name: "Abrir o primeiro chamado" }).click();
  await expect(page).toHaveURL("/abrir");
});

test("uma mudança de situação aparece sozinha, sem tirar o foco", async ({ page }) => {
  await page.clock.install();
  await page.goto("/canhotos");
  await canhotos(page).nth(1).focus();
  await page.route("**/chamados", (rota) =>
    rota.fulfill({ json: [chamado(3), chamado(1, "Impressora", "resolvido")] }),
  );
  await page.clock.runFor(15_000);
  await expect(canhotos(page).nth(1)).toContainText("Resolvido");
  await expect(canhotos(page).nth(1)).toBeFocused();
});

test("se a primeira busca falhar, explica e deixa tentar de novo", async ({ page }) => {
  await page.route("**/chamados", (rota) => rota.fulfill({ status: 500, json: { erro: "Erro interno" } }));
  await page.goto("/canhotos");
  await expect(page.getByRole("alert")).toHaveText("O servidor não conseguiu responder. Tente de novo");
  await page.unroute("**/chamados");
  await page.getByRole("button", { name: "Tentar de novo" }).click();
  await expect(canhotos(page)).toHaveCount(2);
});

test("se a rede cair, os canhotos continuam na tela", async ({ page }) => {
  await page.clock.install();
  await page.goto("/canhotos");
  await expect(canhotos(page)).toHaveCount(2);
  await page.route("**/chamados", (rota) => rota.abort());
  await page.clock.runFor(15_000);
  await expect(page.getByRole("status")).toContainText("Não foi possível atualizar");
  await expect(canhotos(page)).toHaveCount(2);
});

test("mostra o problema como texto e cabe em um celular", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.route("**/chamados", (rota) =>
    rota.fulfill({ json: [chamado(2, "<b>Mouse</b>", "em_andamento"), chamado(1, "x".repeat(200))] }),
  );
  await page.goto("/canhotos");
  await expect(canhotos(page).first()).toContainText("<b>Mouse</b>");
  expect(await larguraQueSobra(page)).toBe(0);
});
