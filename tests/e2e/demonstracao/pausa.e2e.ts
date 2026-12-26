import { expect, test } from "@playwright/test";
import { titulo } from "../ajuda";

test("sem ação por 5 minutos, para de consultar; na primeira ação, volta", async ({ page }) => {
  await page.clock.install();
  await page.goto("/entrar");
  await page.getByRole("button", { name: "Caio, atendente" }).click();
  await expect(titulo(page, "Fila")).toBeVisible();
  await expect(page.getByText("Monitor piscando")).toBeVisible();
  let consultas = 0;
  page.on("request", (pedido) => (consultas += new URL(pedido.url()).pathname === "/chamados" ? 1 : 0));

  // Com a pessoa ali, continua consultando.
  const comPessoa = page.waitForResponse(/\/chamados$/);
  await page.clock.runFor(15_000);
  await comPessoa;

  await page.clock.fastForward("05:00");
  await page.waitForTimeout(200);
  consultas = 0;
  await page.clock.runFor(60_000);
  await page.waitForTimeout(200);
  expect(consultas).toBe(0);

  const naVolta = page.waitForResponse(/\/chamados$/);
  await page.mouse.move(200, 200);
  await naVolta;
  expect(consultas).toBe(1);
  const depois = page.waitForResponse(/\/chamados$/);
  await page.clock.runFor(15_000);
  await depois;
});
