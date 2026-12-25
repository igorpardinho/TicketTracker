import { expect, test, type Page } from "@playwright/test";
import { titulo } from "../ajuda";

const perfil = (page: Page, nome: string) => page.getByRole("button", { name: nome });

test("a capa apresenta os três perfis", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL("/entrar");
  await expect(titulo(page, "TicketTracker")).toBeVisible();
  for (const nome of ["Ana, solicitante", "Caio, atendente", "Renata, admin"]) await expect(perfil(page, nome)).toBeVisible();
});
