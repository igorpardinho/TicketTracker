import { expect, test, type Page } from "@playwright/test";
import { comSessao, criarConta, outroAparelho } from "../ajuda";

const conta = (page: Page, email: string) =>
  page.getByRole("list", { name: "Contas" }).getByRole("listitem").filter({ hasText: email });
const campo = (page: Page, nome: string) => page.getByRole("textbox", { name: nome, exact: true });
const campoSenha = (page: Page) => page.getByLabel("Senha", { exact: true });
const cadastrar = (page: Page) => page.getByRole("button", { name: "Cadastrar" });

const SENHA_NOVA = "senha-dela-1";
const novoLogin = () => `nova-${crypto.randomUUID().slice(0, 8)}`;

test.beforeEach(({ page }) => comSessao(page, "renata"));

async function preencherConta(page: Page, login: string, senha = SENHA_NOVA) {
  await campo(page, "Nome").fill("Lia");
  await campo(page, "E-mail").fill(`${login}@empresa.com`);
  await page.getByLabel("Perfil").selectOption("Atendente");
  await campoSenha(page).fill(senha);
}

const contarEnvios = (page: Page) => {
  const envios: string[] = [];
  page.on("request", (pedido) => pedido.method() !== "GET" && envios.push(pedido.url()));
  return envios;
};

test("cadastra uma conta, que já consegue entrar", async ({ page }) => {
  await page.goto("/contas");
  await expect(page.getByLabel("Perfil")).toHaveValue("solicitante");
  const login = novoLogin();
  await preencherConta(page, login);
  await cadastrar(page).click();
  await expect(page.getByRole("status").filter({ hasText: "Conta de Lia criada." })).toBeVisible();
  await expect(conta(page, login)).toContainText("Atendente");
  await expect(conta(page, login)).toContainText("Ativa");
  for (const nome of ["Nome", "E-mail"]) await expect(campo(page, nome)).toHaveValue("");
  await expect(page.getByLabel("Perfil")).toHaveValue("solicitante");
  await expect(campo(page, "Nome")).toBeFocused();
  expect((await outroAparelho(login, SENHA_NOVA)).entrada).toBe(200);
});

test("a senha salva não aparece mais em lugar nenhum", async ({ page }) => {
  await page.goto("/contas");
  const login = novoLogin();
  await preencherConta(page, login, "segredo-da-lia");
  await page.getByRole("checkbox", { name: "Mostrar senha" }).check();
  await cadastrar(page).click();
  await expect(conta(page, login)).toBeVisible();
  await expect(campoSenha(page)).toHaveValue("");
  await expect(campoSenha(page)).toHaveAttribute("type", "password");
  const guardado = await page.evaluate<string>(
    `document.documentElement.outerHTML + location.href + JSON.stringify([history.state, { ...localStorage }, { ...sessionStorage }])`,
  );
  expect(guardado).not.toContain("segredo-da-lia");
});

test("e-mail já usado é apontado no campo, sem perder o resto", async ({ page }) => {
  const { login } = await criarConta("Bia");
  await page.goto("/contas");
  await preencherConta(page, login.toUpperCase());
  await cadastrar(page).click();
  await expect(campo(page, "E-mail")).toHaveAccessibleDescription("Já existe um usuário com este e-mail");
  await expect(campo(page, "E-mail")).toBeFocused();
  await expect(campo(page, "Nome")).toHaveValue("Lia");
  await expect(page.getByLabel("Perfil")).toHaveValue("atendente");
  await expect(campoSenha(page)).toHaveValue(SENHA_NOVA);
});

test("e-mail inválido é marcado sozinho", async ({ page }) => {
  await page.goto("/contas");
  await preencherConta(page, "x");
  await campo(page, "E-mail").fill("lia@");
  await cadastrar(page).click();
  await expect(campo(page, "E-mail")).toHaveAccessibleDescription("Confira este campo");
  await expect(campo(page, "E-mail")).toBeFocused();
  await expect(campo(page, "Nome")).toHaveAttribute("aria-invalid", "false");
  await expect(campoSenha(page)).toHaveAttribute("aria-invalid", "false");
});

test("não envia com campos vazios", async ({ page }) => {
  await page.goto("/contas");
  const envios = contarEnvios(page);
  await cadastrar(page).click();
  await expect(campo(page, "Nome")).toHaveAccessibleDescription("Escreva o nome");
  await expect(campo(page, "Nome")).toBeFocused();
  await expect(campo(page, "E-mail")).toHaveAccessibleDescription("Escreva o e-mail");
  await expect(campoSenha(page)).toHaveAccessibleDescription("Escreva a senha");
  expect(envios).toEqual([]);
});

test("clique duplo cadastra uma vez", async ({ page }) => {
  await page.goto("/contas");
  const envios = contarEnvios(page);
  const login = novoLogin();
  await preencherConta(page, login);
  await cadastrar(page).dblclick();
  await expect(conta(page, login)).toHaveCount(1);
  expect(envios).toHaveLength(1);
});

test("se a confirmação do cadastro se perder, reconhece a conta criada", async ({ page }) => {
  await page.goto("/contas");
  await page.route("**/usuarios", async (rota) => {
    if (rota.request().method() !== "POST") return rota.fallback();
    await rota.fetch();
    await rota.abort();
  });
  const login = novoLogin();
  await preencherConta(page, login);
  await cadastrar(page).click();
  await expect(page.getByRole("status").filter({ hasText: "Conta de Lia criada." })).toBeVisible();
  await expect(conta(page, login)).toHaveCount(1);
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("sem rede, mantém o que foi digitado", async ({ page }) => {
  await page.goto("/contas");
  await page.route("**/usuarios", (rota) => rota.abort());
  const login = novoLogin();
  await preencherConta(page, login);
  await cadastrar(page).click();
  await expect(page.getByRole("alert")).toHaveText("Sem conexão com o servidor. Verifique a internet e tente de novo");
  await expect(campo(page, "E-mail")).toHaveValue(`${login}@empresa.com`);
  await expect(campoSenha(page)).toHaveValue(SENHA_NOVA);
});

test("a atualização automática não mexe no cadastro em andamento", async ({ page }) => {
  await page.clock.install();
  await page.goto("/contas");
  await campo(page, "E-mail").fill("lia@empresa.com");
  await campo(page, "Nome").fill("Lia");
  await campo(page, "Nome").press("Home");
  const consulta = page.waitForResponse("**/usuarios");
  await page.clock.runFor(15_000);
  await (await consulta).finished();
  await expect(campo(page, "Nome")).toBeFocused();
  await expect(campo(page, "Nome")).toHaveValue("Lia");
  expect(await campo(page, "Nome").evaluate((c: { selectionStart: number }) => c.selectionStart)).toBe(0);
  await expect(campo(page, "E-mail")).toHaveValue("lia@empresa.com");
});

test("sem saber o que havia antes, não diz que uma conta antiga foi criada agora", async ({ page }) => {
  const { login } = await criarConta("Bia");
  let liberar = () => {};
  const liberada = new Promise<void>((pronto) => (liberar = pronto));
  await page.route("**/usuarios", async (rota) => {
    if (rota.request().method() === "POST") {
      liberar();
      return rota.abort();
    }
    await liberada;
    await rota.continue();
  });
  await page.goto("/contas");
  await preencherConta(page, login);
  await cadastrar(page).click();
  await expect(conta(page, login)).toBeVisible();
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(page.getByText("criada.")).toHaveCount(0);
  await expect(campo(page, "Nome")).toHaveValue("Lia");
});
