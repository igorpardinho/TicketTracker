import { expect, test, type Page } from "@playwright/test";
import { botaoEntrar, comSessao, criarConta, outroAparelho, preencher, SENHA, titulo } from "../ajuda";

const NOVA = "senha-nova-1";
const atual = (page: Page) => page.getByLabel("Senha atual");
const nova = (page: Page) => page.getByLabel("Senha nova");
const botao = (page: Page) => page.getByRole("button", { name: "Trocar senha" });

async function abrir(page: Page, nome = "Lia") {
  const conta = await criarConta(nome);
  await comSessao(page, conta.login);
  await page.goto("/senha");
  await expect(atual(page)).toBeVisible();
  return conta;
}

async function trocar(page: Page, senhaAtual = SENHA, senhaNova = NOVA) {
  await atual(page).fill(senhaAtual);
  await nova(page).fill(senhaNova);
  await botao(page).click();
}

const contarEnvios = (page: Page) => {
  const envios: string[] = [];
  page.on("request", (pedido) => pedido.method() === "POST" && envios.push(pedido.url()));
  return envios;
};

test("troca a senha, mantém esta sessão e encerra as outras", async ({ page }) => {
  const { login } = await abrir(page);
  const outro = await outroAparelho(login);
  expect(await outro.eu()).toBe(200);
  await trocar(page);
  const aviso = page.getByRole("status").filter({ hasText: "Senha trocada. Seus outros acessos foram desconectados." });
  await expect(aviso).toBeVisible();
  await expect(aviso).toBeFocused();
  await expect(atual(page)).toHaveValue("");
  await expect(nova(page)).toHaveValue("");
  expect(await outro.eu()).toBe(401);
  expect((await page.request.get("/auth/eu")).status()).toBe(200);
  expect((await outroAparelho(login)).entrada).toBe(401);
  expect((await outroAparelho(login, NOVA)).entrada).toBe(200);
});

test("com a senha atual errada, pede só ela de novo", async ({ page }) => {
  await abrir(page);
  await trocar(page, "errada");
  await expect(page.getByRole("alert")).toHaveText("Senha atual incorreta");
  await expect(atual(page)).toHaveValue("");
  await expect(atual(page)).toBeFocused();
  await expect(nova(page)).toHaveValue(NOVA);
});

test("depois de 5 erros, diz quanto esperar e mantém os campos", async ({ page }) => {
  const { login } = await abrir(page);
  for (let i = 0; i < 5; i++) {
    const dados = { senhaAtual: `errada-${i}`, novaSenha: NOVA };
    expect((await page.request.post("/auth/senha", { data: dados })).status(), login).toBe(403);
  }
  await trocar(page);
  await expect(page.getByRole("alert")).toHaveText("Muitas tentativas. Tente de novo em 15 minutos");
  await expect(atual(page)).toHaveValue(SENHA);
  await expect(nova(page)).toHaveValue(NOVA);
});

test("não envia campo vazio nem senha curta", async ({ page }) => {
  await abrir(page);
  const envios = contarEnvios(page);
  await botao(page).click();
  await expect(atual(page)).toHaveAccessibleDescription("Escreva a senha");
  await expect(atual(page)).toBeFocused();
  await expect(nova(page)).toHaveAccessibleDescription("Escreva a senha");
  await trocar(page, SENHA, "1234567");
  await expect(nova(page)).toHaveAccessibleDescription("Use ao menos 8 caracteres");
  await expect(nova(page)).toHaveAttribute("aria-invalid", "true");
  await expect(nova(page)).toBeFocused();
  expect(envios).toEqual([]);
});

test("avisa quando a senha colada passa do limite", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await abrir(page);
  await page.evaluate(`navigator.clipboard.writeText("b".repeat(200))`);
  await nova(page).focus();
  await nova(page).press("ControlOrMeta+v");
  await expect(nova(page)).toHaveValue("b".repeat(128));
  await expect(nova(page)).toHaveAccessibleDescription("Limite de 128 caracteres atingido");
});

test("espaços nas pontas fazem parte da senha", async ({ page }) => {
  const { login } = await abrir(page);
  await trocar(page, SENHA, "  com espaços  ");
  await expect(page.getByText("Senha trocada.")).toBeVisible();
  expect((await outroAparelho(login, "com espaços")).entrada).toBe(401);
  expect((await outroAparelho(login, "  com espaços  ")).entrada).toBe(200);
});

test("“Mostrar senhas” revela e esconde os dois campos", async ({ page }) => {
  await abrir(page);
  const mostrar = page.getByRole("checkbox", { name: "Mostrar senhas" });
  await expect(mostrar).not.toBeChecked();
  for (const tipo of ["password", "text", "password"]) {
    await expect(atual(page)).toHaveAttribute("type", tipo);
    await expect(nova(page)).toHaveAttribute("type", tipo);
    await mostrar.click();
  }
  // Depois de trocar, a próxima senha digitada não aparece.
  await expect(mostrar).toBeChecked();
  await trocar(page);
  await expect(page.getByText("Senha trocada.")).toBeVisible();
  await expect(mostrar).not.toBeChecked();
});

test("clique duplo envia uma vez", async ({ page }) => {
  await abrir(page);
  const envios = contarEnvios(page);
  await atual(page).fill(SENHA);
  await nova(page).fill(NOVA);
  await botao(page).dblclick();
  await expect(page.getByText("Senha trocada.")).toBeVisible();
  expect(envios).toHaveLength(1);
});

test("se o servidor falhar, mantém os campos", async ({ page }) => {
  await abrir(page);
  await page.route("**/auth/senha", (rota) => rota.fulfill({ status: 500, json: { erro: "Erro interno" } }));
  await trocar(page);
  await expect(page.getByRole("alert")).toHaveText("O servidor não conseguiu responder. Tente de novo");
  await expect(atual(page)).toHaveValue(SENHA);
  await expect(nova(page)).toHaveValue(NOVA);
});

test("se a confirmação se perder, explica que a senha nova pode já valer", async ({ page }) => {
  const { login } = await abrir(page);
  await page.route("**/auth/senha", async (rota) => {
    await rota.fetch();
    await rota.abort();
  });
  await trocar(page);
  await expect(page.getByRole("alert")).toHaveText(
    "O servidor não confirmou a troca. A senha nova pode já estar valendo: saia e entre com ela para conferir",
  );
  await expect(atual(page)).toHaveValue("");
  await expect(nova(page)).toHaveValue("");
  expect((await outroAparelho(login, NOVA)).entrada).toBe(200);
});

test("com a sessão vencida, vai ao login e volta com os campos vazios", async ({ page, context }) => {
  const { login } = await abrir(page);
  await context.clearCookies();
  await trocar(page);
  await expect(titulo(page, "Entrar")).toBeVisible();
  await preencher(page, login);
  await botaoEntrar(page).click();
  await expect(page).toHaveURL("/senha");
  await expect(atual(page)).toHaveValue("");
  await expect(nova(page)).toHaveValue("");
});

test("o gerenciador de senhas sabe de quem é cada campo", async ({ page }) => {
  const { login } = await abrir(page);
  await expect(atual(page)).toHaveAttribute("autocomplete", "current-password");
  await expect(nova(page)).toHaveAttribute("autocomplete", "new-password");
  const usuario = page.locator("form input[autocomplete=username]");
  await expect(usuario).toHaveValue(`${login}@empresa.com`);
  await expect(usuario).toBeHidden();
});

for (const nome of ["ana", "caio", "renata"]) {
  test(`${nome} abre a tela pelo menu`, async ({ page }) => {
    await comSessao(page, nome);
    await page.goto("/");
    await page.getByRole("link", { name: "Trocar senha" }).click();
    await expect(titulo(page, "Trocar senha")).toBeFocused();
    await expect(atual(page)).toBeVisible();
  });
}
