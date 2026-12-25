import { expect, test, type Page } from "@playwright/test";
import { comSessao, corEm, larguraQueSobra, puxarVia, titulo } from "./ajuda";

// O solicitante não sabe que existe outra via, então para ele o nome é outro.
const branca = (page: Page) => page.getByRole("region", { name: /^(Via do solicitante|Ordem de serviço)$/ });
const amarela = (page: Page) => page.getByRole("region", { name: "Via interna" });

const PUBLICOS = ["Acontece também pela bandeja de baixo?", "Só na de cima. Pela de baixo sai normal."];
const INTERNOS = ["Parece o rolete de tração.", "Tem um rolete no armário do 1º andar."];

for (const nome of ["caio", "renata"]) {
  test(`${nome} lê as duas vias`, async ({ page }) => {
    await comSessao(page, nome);
    await page.goto("/ficha/1");
    await expect(titulo(page, "Ordem de serviço nº 0001")).toBeVisible();
    for (const texto of [
      "Ana",
      "22/12/2026",
      "Impressora do 2º andar puxa duas folhas",
      "Já troquei o papel e limpei a bandeja.",
      "Em andamento",
    ]) {
      await expect(branca(page)).toContainText(texto);
    }
    await expect(branca(page).getByRole("listitem")).toContainText(PUBLICOS);
    await expect(branca(page)).not.toContainText("rolete");
    await puxarVia(page);
    await expect(amarela(page).getByRole("listitem")).toContainText([
      PUBLICOS[0]!,
      INTERNOS[0]!,
      PUBLICOS[1]!,
      INTERNOS[1]!,
    ]);
    await expect(amarela(page).getByRole("listitem").filter({ hasText: "só para a equipe" })).toContainText(INTERNOS);
  });
}

test("o solicitante recebe só a branca, sem menção à outra", async ({ page }) => {
  await comSessao(page, "ana");
  await page.goto("/ficha/1");
  await expect(branca(page).getByRole("listitem")).toContainText(PUBLICOS);
  await expect(page.getByRole("region", { name: /via/i })).toHaveCount(0);
  const texto = await page.locator("body").innerText();
  expect(texto).not.toMatch(/intern|equipe|rolete/i);
});

for (const id of [2, 999999]) {
  test(`o chamado ${id}, que não é da pessoa, não aparece`, async ({ page }) => {
    await page.clock.install();
    await comSessao(page, "ana");
    let consultas = 0;
    page.on("request", (pedido) => (consultas += pedido.url().endsWith(`/chamados/${id}`) ? 1 : 0));
    await page.goto(`/ficha/${id}`);
    await expect(page.getByText("Este chamado não existe ou não é seu")).toBeVisible();
    // Não adianta insistir a cada 15 segundos.
    await page.clock.runFor(60_000);
    expect(consultas).toBe(1);
    await page.getByRole("main").getByRole("link", { name: "Voltar para meus chamados" }).click();
    await expect(page).toHaveURL("/canhotos");
  });
}

test("um chamado sem comentários diz isso", async ({ page }) => {
  await comSessao(page, "elisa");
  await page.goto("/ficha/2");
  await expect(branca(page).getByText("Nenhuma resposta ainda.")).toBeVisible();
});

test("um comentário novo aparece sozinho", async ({ page }) => {
  await page.clock.install();
  await comSessao(page, "ana");
  await page.goto("/ficha/1");
  await expect(branca(page).getByRole("listitem")).toHaveCount(2);
  await page.route("**/chamados/1/comentarios", async (rota) => {
    const conversa = await (await rota.fetch()).json();
    await rota.fulfill({ json: [...conversa, { ...conversa[0], id: 99, texto: "Troquei o rolete." }] });
  });
  await page.clock.runFor(15_000);
  await expect(branca(page).getByText("Troquei o rolete.")).toBeVisible();
});

test("texto com HTML e linhas enormes aparece como foi escrito", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await comSessao(page, "caio");
  const descricao = `<img src=x onerror="document.title='invadido'">\nsegunda linha\n${"x".repeat(200)}`;
  await page.route("**/chamados/1", async (rota) => {
    const chamado = await (await rota.fetch()).json();
    await rota.fulfill({ json: { ...chamado, titulo: "y".repeat(200), descricao } });
  });
  await page.goto("/ficha/1");
  await expect(branca(page)).toContainText("<img src=x onerror=");
  // `innerText` só separa as linhas se a tela também separar.
  expect(await branca(page).innerText()).toContain("\nsegunda linha\n");
  await expect(page.locator("img")).toHaveCount(0);
  await expect(page).toHaveTitle("Ordem de serviço nº 0001 | TicketTracker");
  expect(await larguraQueSobra(page)).toBeLessThanOrEqual(0);
});

test("se um dos pedidos falhar ao abrir, explica e deixa tentar de novo", async ({ page }) => {
  await comSessao(page, "caio");
  await page.route("**/chamados/1/comentarios", (rota) => rota.abort());
  await page.goto("/ficha/1");
  await expect(page.getByRole("alert")).toContainText("Sem conexão com o servidor");
  await page.unroute("**/chamados/1/comentarios");
  await page.getByRole("button", { name: "Tentar de novo" }).click();
  await expect(branca(page).getByRole("listitem")).toHaveCount(2);
  await expect(titulo(page, "Ordem de serviço nº 0001")).toBeFocused();
});

test("uma conversa enorme não desmancha as folhas", async ({ page }) => {
  // Sem o movimento, a folha já está no lugar quando a cor é medida.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await comSessao(page, "caio");
  await page.route("**/chamados/1/comentarios", async (rota) => {
    const [modelo] = await (await rota.fetch()).json();
    await rota.fulfill({ json: [1, 2, 3].map((id) => ({ ...modelo, id, texto: "linha\n".repeat(1000) })) });
  });
  await page.goto("/ficha/1");
  await puxarVia(page);
  await expect(amarela(page).getByRole("listitem")).toHaveCount(3);
  const folha = (await amarela(page).boundingBox())!;
  expect(folha.height).toBeGreaterThan(70_000);
  await expect.poll(() => corEm(page, folha.x + 10, folha.y + 60)).toBe("255,226,122");
  expect(await corEm(page, folha.x + 10, folha.y - 25)).toBe("147,168,160");
});

test("a folha branca não pula quando o chamado chega", async ({ page }) => {
  await comSessao(page, "caio");
  let liberar = () => {};
  const liberada = new Promise<void>((pronto) => (liberar = pronto));
  await page.route("**/chamados/1", async (rota) => {
    await liberada;
    await rota.continue();
  });
  await page.goto("/ficha/1");
  const antes = await titulo(page, "Ordem de serviço nº 0001").boundingBox();
  liberar();
  await expect(amarela(page)).toBeVisible();
  expect((await titulo(page, "Ordem de serviço nº 0001").boundingBox())!.x).toBe(antes!.x);
});
