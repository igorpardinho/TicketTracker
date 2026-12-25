import { expect, test, type Page } from "@playwright/test";
import { chamarComo, comSessao, criarConta, outroAparelho, SENHA, titulo } from "../ajuda";

const NOVA = "senha-nova-1";
const linha = (page: Page, login: string) =>
  page.getByRole("list", { name: "Contas" }).getByRole("listitem").filter({ hasText: `${login}@empresa.com` });
const botao = (page: Page, login: string, nome: string) => linha(page, login).getByRole("button", { name: nome, exact: true });
const novaSenha = (page: Page, login: string) => linha(page, login).getByLabel("Senha nova");

const AVISO_DESATIVAR = "Lia perde o acesso agora: a sessão será desconectada.";

async function abrirCom(page: Page, nome = "Lia") {
  const conta = await criarConta(nome);
  await comSessao(page, "renata");
  await page.goto("/contas");
  await expect(linha(page, conta.login)).toBeVisible();
  return conta;
}

const contarEnvios = (page: Page) => {
  const envios: string[] = [];
  page.on("request", (pedido) => pedido.method() !== "GET" && envios.push(pedido.url()));
  return envios;
};

test("desativar avisa, encerra o acesso, e reativar devolve", async ({ page }) => {
  const { login } = await abrirCom(page);
  const aparelho = await outroAparelho(login);
  await botao(page, login, "Desativar Lia").click();
  await expect(linha(page, login)).toContainText(AVISO_DESATIVAR);
  await expect(botao(page, login, "Confirmar")).toBeFocused();
  await expect(linha(page, login).getByRole("group", { name: "Desativar Lia" })).toHaveAccessibleDescription(AVISO_DESATIVAR);
  expect(await aparelho.eu()).toBe(200);
  await botao(page, login, "Confirmar").click();
  await expect(linha(page, login)).toContainText("Desativada");
  await expect(linha(page, login)).not.toContainText(AVISO_DESATIVAR);
  await expect(botao(page, login, "Reativar Lia")).toBeFocused();
  await expect(linha(page, login).getByRole("status")).toHaveText("Conta de Lia desativada.");
  expect(await aparelho.eu()).toBe(401);
  expect((await outroAparelho(login)).entrada).toBe(403);

  await botao(page, login, "Reativar Lia").click();
  await expect(botao(page, login, "Desativar Lia")).toBeFocused();
  await expect(linha(page, login)).toContainText("Ativa");
  await expect(linha(page, login).getByRole("status")).toHaveText("Conta de Lia reativada.");
  expect((await outroAparelho(login)).entrada).toBe(200);
});

test("redefinir a senha avisa, desconecta a pessoa, e só a nova entra", async ({ page }) => {
  const { login } = await abrirCom(page);
  const aparelho = await outroAparelho(login);
  await botao(page, login, "Redefinir senha de Lia").click();
  await expect(linha(page, login)).toContainText("A pessoa será desconectada e precisará da senha nova.");
  await expect(novaSenha(page, login)).toBeFocused();
  await novaSenha(page, login).fill(NOVA);
  await botao(page, login, "Salvar senha").click();
  await expect(linha(page, login).getByRole("status")).toHaveText("Senha de Lia redefinida.");
  await expect(botao(page, login, "Redefinir senha de Lia")).toBeFocused();
  await expect(novaSenha(page, login)).toHaveCount(0);
  expect(await page.content()).not.toContain(NOVA);
  expect(await aparelho.eu()).toBe(401);
  expect((await outroAparelho(login)).entrada).toBe(401);
  expect((await outroAparelho(login, NOVA)).entrada).toBe(200);
});

test("redefinir a senha libera quem errou demais", async ({ page }) => {
  const { login } = await abrirCom(page);
  for (let i = 0; i < 5; i++) await outroAparelho(login, "errada");
  expect((await outroAparelho(login)).entrada).toBe(429);
  await botao(page, login, "Redefinir senha de Lia").click();
  await novaSenha(page, login).fill(NOVA);
  await novaSenha(page, login).press("Enter");
  await expect(linha(page, login).getByRole("status")).toHaveText("Senha de Lia redefinida.");
  expect((await outroAparelho(login, NOVA)).entrada).toBe(200);
});

test("senha curta não é enviada", async ({ page }) => {
  const { login } = await abrirCom(page);
  const envios = contarEnvios(page);
  await botao(page, login, "Redefinir senha de Lia").click();
  await novaSenha(page, login).fill("1234567");
  await botao(page, login, "Salvar senha").click();
  await expect(novaSenha(page, login)).toHaveAccessibleDescription("Use ao menos 8 caracteres");
  await expect(novaSenha(page, login)).toBeFocused();
  expect(envios).toEqual([]);
});

test("cancelar ou Esc descarta a senha e devolve o foco", async ({ page }) => {
  const { login } = await abrirCom(page);
  const envios = contarEnvios(page);
  for (const desistir of [
    () => botao(page, login, "Cancelar").click(),
    () => page.keyboard.press("Escape"),
  ]) {
    await botao(page, login, "Redefinir senha de Lia").click();
    await expect(novaSenha(page, login)).toHaveValue("");
    await novaSenha(page, login).fill(NOVA);
    await desistir();
    await expect(novaSenha(page, login)).toHaveCount(0);
    await expect(botao(page, login, "Redefinir senha de Lia")).toBeFocused();
  }
  await botao(page, login, "Desativar Lia").click();
  await page.keyboard.press("Escape");
  await expect(botao(page, login, "Desativar Lia")).toBeFocused();
  expect(envios).toEqual([]);
});

test("só um painel fica aberto por vez", async ({ page }) => {
  const outra = await criarConta("Bia");
  const { login } = await abrirCom(page);
  await botao(page, login, "Redefinir senha de Lia").click();
  await novaSenha(page, login).fill(NOVA);
  await botao(page, outra.login, "Redefinir senha de Bia").click();
  await expect(novaSenha(page, login)).toHaveCount(0);
  await expect(novaSenha(page, outra.login)).toHaveValue("");
  await botao(page, outra.login, "Desativar Bia").click();
  await expect(novaSenha(page, outra.login)).toHaveCount(0);
  await expect(botao(page, outra.login, "Confirmar")).toBeFocused();
});

test("a atualização automática não mexe no painel aberto", async ({ page }) => {
  await page.clock.install();
  const { login } = await abrirCom(page);
  await botao(page, login, "Redefinir senha de Lia").click();
  await novaSenha(page, login).fill(NOVA);
  await novaSenha(page, login).press("Home");
  const consulta = page.waitForResponse("**/usuarios");
  await page.clock.runFor(15_000);
  await (await consulta).finished();
  // Dá tempo de a tela aplicar a resposta.
  await page.waitForTimeout(300);
  await expect(novaSenha(page, login)).toBeFocused();
  await expect(novaSenha(page, login)).toHaveValue(NOVA);
  expect(await novaSenha(page, login).evaluate((c: { selectionStart: number }) => c.selectionStart)).toBe(0);
});

test("se outra pessoa já desativou a conta, o painel de desativar fecha", async ({ page }) => {
  await page.clock.install();
  const { id, login } = await abrirCom(page);
  await botao(page, login, "Desativar Lia").click();
  await chamarComo("renata", "patch", `/usuarios/${id}/ativo`, { ativo: false });
  await page.clock.runFor(15_000);
  await expect(linha(page, login)).toContainText("Desativada");
  await expect(botao(page, login, "Confirmar")).toHaveCount(0);
  // O Enter que a pessoa já ia apertar não pode cair em "Reativar".
  const envios = contarEnvios(page);
  await expect(linha(page, login)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(linha(page, login)).toContainText("Desativada");
  expect(envios).toEqual([]);
});

test("se a API falhar, o painel continua aberto com o motivo", async ({ page }) => {
  const { login } = await abrirCom(page);
  await page.route("**/usuarios/*/senha", (rota) => rota.fulfill({ status: 500, json: { erro: "Erro interno" } }));
  await botao(page, login, "Redefinir senha de Lia").click();
  await novaSenha(page, login).fill(NOVA);
  await botao(page, login, "Salvar senha").click();
  await expect(linha(page, login).getByRole("alert")).toHaveText("O servidor não conseguiu responder. Tente de novo");
  await expect(novaSenha(page, login)).toHaveValue(NOVA);
});

test("se a confirmação de desativar se perder, a lista mostra o que valeu", async ({ page }) => {
  const { login } = await abrirCom(page);
  await page.route("**/ativo", async (rota) => {
    await rota.fetch();
    await rota.abort();
  });
  await botao(page, login, "Desativar Lia").click();
  await botao(page, login, "Confirmar").click();
  await expect(linha(page, login)).toContainText("Desativada");
  await expect(botao(page, login, "Reativar Lia")).toBeFocused();
});

test("se o próprio admin foi desativado, a ação leva ao login", async ({ page }) => {
  const admin = await criarConta("Rui", "admin");
  const { login } = await criarConta("Lia");
  await comSessao(page, admin.login);
  await page.goto("/contas");
  await expect(linha(page, login)).toBeVisible();
  await chamarComo("renata", "patch", `/usuarios/${admin.id}/ativo`, { ativo: false });
  await botao(page, login, "Desativar Lia").click();
  await botao(page, login, "Confirmar").click();
  await expect(titulo(page, "Entrar")).toBeVisible();
  expect((await outroAparelho(login, SENHA)).entrada).toBe(200);
});

test("clique duplo em confirmar envia uma vez e não reativa", async ({ page }) => {
  const { login } = await abrirCom(page);
  const envios = contarEnvios(page);
  await botao(page, login, "Desativar Lia").click();
  await botao(page, login, "Confirmar").dblclick();
  await expect(botao(page, login, "Reativar Lia")).toBeVisible();
  await page.waitForTimeout(300);
  await expect(linha(page, login)).toContainText("Desativada");
  expect(envios).toHaveLength(1);
});

test("com movimento reduzido, nada se anima", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const { login } = await abrirCom(page);
  await botao(page, login, "Redefinir senha de Lia").click();
  await expect(novaSenha(page, login)).toBeVisible();
  expect(await page.evaluate<number>("document.getAnimations().length")).toBe(0);
});

test("segurar Enter não passa pela confirmação", async ({ page }) => {
  const { login } = await abrirCom(page);
  const envios = contarEnvios(page);
  await botao(page, login, "Desativar Lia").focus();
  for (let i = 0; i < 15; i++) {
    await page.keyboard.down("Enter");
    await page.waitForTimeout(30);
  }
  await page.keyboard.up("Enter");
  await expect(botao(page, login, "Confirmar")).toBeFocused();
  expect(envios).toEqual([]);
  await page.keyboard.press("Enter");
  await expect(linha(page, login)).toContainText("Desativada");
});

// Segura a resposta de um pedido até o teste liberar.
async function segurar(page: Page, metodo: string, caminho: string) {
  let liberar = () => {};
  const liberada = new Promise<void>((pronto) => (liberar = pronto));
  await page.route(caminho, async (rota) => {
    if (rota.request().method() !== metodo) return rota.fallback();
    const response = await rota.fetch();
    await liberada;
    await rota.fulfill({ response });
  });
  return () => liberar();
}

test("um cadastro que termina depois não tira o foco de quem digita uma senha", async ({ page }) => {
  const { login } = await abrirCom(page);
  const liberar = await segurar(page, "POST", "**/usuarios");
  await page.getByRole("textbox", { name: "Nome", exact: true }).fill("Nina");
  await page.getByRole("textbox", { name: "E-mail", exact: true }).fill(`x${login}@empresa.com`);
  await page.getByLabel("Senha", { exact: true }).fill(NOVA);
  await page.getByRole("button", { name: "Cadastrar" }).click();
  await botao(page, login, "Redefinir senha de Lia").click();
  await page.keyboard.type("segredo");
  liberar();
  await expect(page.getByText("Conta de Nina criada.")).toBeVisible();
  await page.keyboard.type("-dela");
  await expect(novaSenha(page, login)).toHaveValue("segredo-dela");
  await expect(page.getByRole("textbox", { name: "Nome", exact: true })).toHaveValue("");
});

test("uma senha salva depois não tira o foco de quem preenche o cadastro", async ({ page }) => {
  const { login } = await abrirCom(page);
  const liberar = await segurar(page, "PUT", "**/senha");
  await botao(page, login, "Redefinir senha de Lia").click();
  await novaSenha(page, login).fill(NOVA);
  await botao(page, login, "Salvar senha").click();
  const nome = page.getByRole("textbox", { name: "Nome", exact: true });
  await nome.click();
  await page.keyboard.type("Maria");
  liberar();
  await expect(linha(page, login).getByRole("status")).toHaveText("Senha de Lia redefinida.");
  await page.keyboard.type(" Aparecida");
  await expect(nome).toHaveValue("Maria Aparecida");
});

test("o erro de uma mudança some quando a lista mostra que ela valeu", async ({ page }) => {
  await page.clock.install();
  const { login } = await abrirCom(page);
  await page.route("**/ativo", async (rota) => {
    await rota.fetch();
    await rota.abort();
  });
  await page.route("**/usuarios", (rota) => rota.abort());
  await botao(page, login, "Desativar Lia").click();
  await botao(page, login, "Confirmar").click();
  await expect(linha(page, login).getByRole("alert")).toBeVisible();
  await page.unroute("**/usuarios");
  await page.clock.runFor(15_000);
  await expect(linha(page, login)).toContainText("Desativada");
  await expect(linha(page, login).getByRole("alert")).toHaveCount(0);
});
