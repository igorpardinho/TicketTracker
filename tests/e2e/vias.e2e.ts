import { expect, test, type Page } from "@playwright/test";
import { abaDaVia as aba, alcancaveis, comSessao, larguraQueSobra, puxarVia } from "./ajuda";

const branca = (page: Page) => page.getByRole("region", { name: "Via do solicitante" });
const amarela = (page: Page) => page.getByRole("region", { name: "Via interna" });
const puxada = (page: Page) => expect(aba(page)).toHaveAttribute("aria-expanded", "true");
const guardada = (page: Page) => expect(aba(page)).toHaveAttribute("aria-expanded", "false");

async function abrir(page: Page, { largura = 1280, id = 1 } = {}) {
  await page.setViewportSize({ width: largura, height: 800 });
  await comSessao(page, "caio");
  await page.goto(`/ficha/${id}`);
  await expect(branca(page).getByText("Solicitante", { exact: true })).toBeVisible();
}

// Espera a folha ficar dez quadros no mesmo lugar e devolve onde ela ficou. Conta quadros dentro da página:
// duas leituras seguidas daqui podem cair antes de o movimento começar.
async function parada(page: Page, folha = amarela(page)) {
  const nome = await folha.getAttribute("aria-label");
  await page.evaluate(`(async () => {
    const folha = document.querySelector("[aria-label='${nome}']");
    let x = NaN;
    for (let iguais = 0; iguais < 10; iguais++) {
      await new Promise(requestAnimationFrame);
      const agora = folha.getBoundingClientRect().x;
      if (!(Math.abs(agora - x) < 0.1)) [x, iguais] = [agora, 0];
    }
  })()`);
  return (await folha.boundingBox())!;
}

// Segura a aba e a leva `dx` pixels para o lado, sem soltar.
async function segurar(page: Page, dx: number, passos = 10) {
  const area = (await aba(page).boundingBox())!;
  const x = area.x + area.width / 2;
  await page.mouse.move(x, area.y + 60);
  await page.mouse.down();
  await page.mouse.move(x + dx, area.y + 60, { steps: passos });
}

test("começa guardada, com o número de anotações e fora do teclado", async ({ page }) => {
  await abrir(page);
  await guardada(page);
  await expect(aba(page)).toHaveAccessibleName("Puxar a via interna, 2 anotações");
  await expect(alcancaveis(amarela(page), "li")).toHaveCount(0);
  await expect(alcancaveis(amarela(page), "textarea")).toHaveCount(0);
  await expect(alcancaveis(branca(page), "textarea")).toHaveCount(1);
  await aba(page).focus();
  await page.keyboard.press("Tab");
  expect(await page.evaluate<boolean>(`!!document.activeElement.closest("[aria-label='Via interna']")`)).toBe(false);
});

test("o botão puxa e guarda, com mouse e teclado", async ({ page }) => {
  await abrir(page);
  await aba(page).click();
  await expect(aba(page)).toHaveAccessibleName("Guardar a via interna");
  await expect(alcancaveis(amarela(page), "li")).toHaveCount(4);
  const a = await parada(page);
  const b = await parada(page, branca(page));
  expect(b.x).toBeGreaterThanOrEqual(0);
  expect(a.x).toBeGreaterThanOrEqual(b.x + b.width);
  expect(a.x + a.width).toBeLessThanOrEqual(1280);
  await aba(page).press("Enter");
  await guardada(page);
  await expect(aba(page)).toBeFocused();
  await expect(alcancaveis(amarela(page), "li")).toHaveCount(0);
});

test("arrastar além da metade puxa, e aquém dela devolve", async ({ page }) => {
  await abrir(page);
  await segurar(page, 60);
  // Parado antes de soltar: o que conta é a posição, não o embalo.
  await page.waitForTimeout(150);
  await page.mouse.up();
  await guardada(page);
  await parada(page);
  await segurar(page, 200);
  await page.waitForTimeout(150);
  await page.mouse.up();
  await puxada(page);
  await page.waitForTimeout(150);
  await puxada(page);
});

test("um puxão curto e rápido também puxa", async ({ page }) => {
  await abrir(page);
  // Dentro da página, para a demora entre o teste e o navegador não virar uma pausa antes de soltar.
  await aba(page).evaluate(`(async () => {
    const aba = document.querySelector("[aria-expanded]");
    const { x, y } = aba.getBoundingClientRect();
    const evento = (tipo, dx) =>
      aba.dispatchEvent(new PointerEvent(tipo, { bubbles: true, pointerId: 1, clientX: x + 20 + dx, clientY: y + 60 }));
    evento("pointerdown", 0);
    for (const dx of [20, 50, 90]) {
      await new Promise(requestAnimationFrame);
      evento("pointermove", dx);
    }
    evento("pointerup", 90);
  })()`);
  await puxada(page);
});

test("durante o arraste, a folha fica sob o mouse, mesmo se chegar uma resposta", async ({ page }) => {
  await page.clock.install();
  await abrir(page);
  await page.route("**/chamados/1/comentarios", async (rota) => {
    const conversa = await (await rota.fetch()).json();
    await rota.fulfill({ json: [...conversa, { ...conversa[0], id: 99, texto: "Chegou agora." }] });
  });
  await segurar(page, 100);
  await page.clock.runFor(100);
  const antes = (await amarela(page).boundingBox())!.x;
  await page.clock.runFor(15_000);
  await expect(branca(page).getByText("Chegou agora.")).toBeVisible();
  expect(Math.abs((await amarela(page).boundingBox())!.x - antes)).toBeLessThan(2);
  await page.mouse.up();
});

test("no celular, a branca desliza e deixa uma borda para voltar", async ({ page }) => {
  await abrir(page, { largura: 390 });
  await puxarVia(page);
  const b = await parada(page, branca(page));
  expect(Math.round(b.x + b.width - (await amarela(page).boundingBox())!.x)).toBeLessThanOrEqual(34);
  expect(b.x + b.width).toBeGreaterThan(20);
  // Coberta, a branca sai do teclado e do leitor de tela.
  await expect(alcancaveis(branca(page), "h1")).toHaveCount(0);
  await expect(alcancaveis(amarela(page), "textarea")).toBeVisible();
  expect(await larguraQueSobra(page)).toBeLessThanOrEqual(0);
  await page.mouse.click(b.x + b.width - 10, b.y + 100);
  await guardada(page);
  await expect(alcancaveis(branca(page), "h1")).toBeVisible();
});

test("no celular, a aba deixa a página rolar na vertical", async ({ page }) => {
  await abrir(page, { largura: 390 });
  await expect(aba(page)).toHaveCSS("touch-action", "pan-y");
});

test("mudar o tamanho da janela reacomoda as folhas", async ({ page }) => {
  await abrir(page);
  await puxarVia(page);
  await page.setViewportSize({ width: 390, height: 800 });
  await parada(page, branca(page));
  await puxada(page);
  expect(await larguraQueSobra(page)).toBeLessThanOrEqual(0);
  const estreita = (await amarela(page).boundingBox())!;
  expect(estreita.x).toBeGreaterThanOrEqual(0);
  expect(estreita.x + estreita.width).toBeLessThanOrEqual(390);
  await page.setViewportSize({ width: 1280, height: 800 });
  const b = await parada(page, branca(page));
  expect((await parada(page)).x).toBeGreaterThanOrEqual(b.x + b.width);
});

test("em tela larga, continua puxada de um chamado para o outro", async ({ page }) => {
  await comSessao(page, "caio");
  await page.goto("/fila");
  await page.getByRole("link", { name: "Monitor piscando" }).click();
  await puxarVia(page);
  await page.getByRole("link", { name: "Voltar para a fila" }).click();
  await page.getByRole("link", { name: "Sem acesso ao e-mail" }).click();
  await puxada(page);
});

test("com movimento reduzido, troca de posição na hora", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await abrir(page);
  await aba(page).click();
  const x = (await amarela(page).boundingBox())!.x;
  await page.waitForTimeout(150);
  expect((await amarela(page).boundingBox())!.x).toBe(x);
  expect(x).toBeGreaterThan((await branca(page).boundingBox())!.x + 500);
});

test("o solicitante vê só a branca, centralizada", async ({ page }) => {
  await comSessao(page, "ana");
  await page.goto("/ficha/1");
  const folha = (await page.getByRole("region", { name: "Ordem de serviço" }).boundingBox())!;
  expect(folha.width).toBe(560);
  expect(folha.x + folha.width / 2).toBe(640);
  await expect(aba(page)).toHaveCount(0);
});
