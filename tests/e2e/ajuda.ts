import { expect, type Page } from "@playwright/test";

export const SENHA = "senha-de-teste-1";

export const email = (page: Page) => page.getByLabel("E-mail");
export const senha = (page: Page) => page.getByLabel("Senha");
export const botaoEntrar = (page: Page) => page.getByRole("button", { name: "Entrar" });
export const titulo = (page: Page, nome: string) => page.getByRole("heading", { level: 1, name: nome });

export async function preencher(page: Page, nome: string, valor = SENHA) {
  await email(page).fill(`${nome}@empresa.com`);
  await senha(page).fill(valor);
}

export async function entrar(page: Page, nome: string) {
  await preencher(page, nome);
  await botaoEntrar(page).click();
  await expect(page.getByRole("button", { name: "Sair" })).toBeVisible();
}

// Abre a sessão sem passar pela tela de login, para os testes que não tratam dela.
export async function comSessao(page: Page, nome: string) {
  const resposta = await page.request.post("/auth/login", { data: { email: `${nome}@empresa.com`, senha: SENHA } });
  expect(resposta.status()).toBe(200);
}

export const larguraQueSobra = (page: Page) =>
  page.evaluate<number>("document.documentElement.scrollWidth - innerWidth");
