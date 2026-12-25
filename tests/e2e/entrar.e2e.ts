import { readdir, readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { botaoEntrar as botao, comSessao, email, entrar, larguraQueSobra, preencher, senha, SENHA, titulo } from "./ajuda";

for (const [nome, caminho, texto] of [
  ["ana", "/canhotos", "Meus chamados"],
  ["caio", "/fila", "Fila"],
  ["renata", "/fila", "Fila"],
] as const) {
  test(`${nome} entra e cai em ${caminho}`, async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveURL("/entrar");
    await expect(page).toHaveTitle("Entrar | TicketTracker");
    await entrar(page, nome);
    await expect(page).toHaveURL(caminho);
    await expect(page).toHaveTitle(`${texto} | TicketTracker`);
    await expect(titulo(page, texto)).toBeFocused();
  });
}

test("a instalação normal não tem a capa da demonstração", async ({ page }) => {
  await page.goto("/entrar");
  await expect(titulo(page, "Entrar")).toBeVisible();
  await expect(page.getByRole("button", { name: "Ana, solicitante" })).toHaveCount(0);
  const pasta = "web/dist/assets";
  for (const arquivo of (await readdir(pasta)).filter((nome) => nome.endsWith(".js"))) {
    const codigo = await readFile(`${pasta}/${arquivo}`, "utf8");
    expect(codigo).not.toContain("Entre e mexa à vontade");
    expect(codigo).not.toContain("demonstracao");
  }
});

test("o menu mostra só o que o perfil acessa e marca a tela atual", async ({ page, browser }) => {
  await page.goto("/");
  await entrar(page, "renata");
  await expect(page.getByRole("link", { name: "Fila" })).toHaveAttribute("aria-current", "page");
  await page.getByRole("link", { name: "Contas" }).click();
  await expect(page).toHaveURL("/contas");
  await expect(titulo(page, "Contas")).toBeFocused();
  await expect(page.getByRole("link", { name: "Contas" })).toHaveAttribute("aria-current", "page");
  await page.goBack();
  await expect(titulo(page, "Fila")).toBeVisible();

  const outra = await browser.newPage();
  await outra.goto("/");
  await entrar(outra, "caio");
  await expect(outra.getByRole("link", { name: "Fila" })).toBeVisible();
  await expect(outra.getByRole("link", { name: "Contas" })).toHaveCount(0);
  await outra.close();
});

test("sem sessão, volta ao destino depois do login", async ({ page }) => {
  await page.goto("/ficha/1");
  await expect(page).toHaveURL("/entrar?volta=%2Fficha%2F1");
  await entrar(page, "caio");
  await expect(page).toHaveURL("/ficha/1");
  await expect(titulo(page, "Ordem de serviço nº 0001")).toBeVisible();
});

test("não volta para outro site", async ({ page }) => {
  await page.goto("/entrar?volta=//site.com");
  await entrar(page, "caio");
  await expect(page).toHaveURL("/fila");
});

test("a sessão continua depois de recarregar", async ({ page }) => {
  await page.goto("/");
  await entrar(page, "ana");
  await page.reload();
  await expect(titulo(page, "Meus chamados")).toBeVisible();
});

test("senha errada mantém o e-mail e pede a senha de novo", async ({ page }) => {
  await page.goto("/entrar");
  await preencher(page, "caio", "senha-errada");
  await botao(page).click();
  await expect(page.getByRole("alert")).toHaveText("E-mail ou senha inválidos");
  await expect(email(page)).toHaveValue("caio@empresa.com");
  await expect(senha(page)).toHaveValue("");
  await expect(senha(page)).toBeFocused();
});

test("depois de 5 erros, diz quanto esperar", async ({ page }) => {
  await page.goto("/entrar");
  for (let i = 0; i < 5; i++) {
    await preencher(page, "bruno", `errada-${i}`);
    const resposta = page.waitForResponse("**/auth/login");
    await botao(page).click();
    expect((await resposta).status()).toBe(401);
    await expect(botao(page)).toBeEnabled();
  }
  await preencher(page, "bruno");
  await botao(page).click();
  await expect(page.getByRole("alert")).toHaveText("Muitas tentativas. Tente de novo em 15 minutos");
});

test("conta desativada explica o que fazer", async ({ page }) => {
  await page.goto("/entrar");
  await preencher(page, "davi");
  await botao(page).click();
  await expect(page.getByRole("alert")).toHaveText("Esta conta está desativada. Procure um administrador");
});

test("dois envios seguidos fazem uma requisição só", async ({ page }) => {
  let envios = 0;
  await page.route("**/auth/login", async (rota) => {
    envios += 1;
    await new Promise((pronto) => setTimeout(pronto, 400));
    await rota.continue();
  });
  await page.goto("/entrar");
  await preencher(page, "ana");
  // Dois eventos no mesmo instante, antes de a tela ter chance de desabilitar o botão.
  await page.evaluate("const f = document.querySelector('form'); f.requestSubmit(); f.requestSubmit();");
  await expect(botao(page)).toBeDisabled();
  await expect(titulo(page, "Meus chamados")).toBeVisible();
  expect(envios).toBe(1);
});

test("sem rede no login, mostra o erro e mantém a senha digitada", async ({ page }) => {
  await page.goto("/entrar");
  await page.route("**/auth/login", (rota) => rota.abort());
  await preencher(page, "ana");
  await botao(page).click();
  await expect(page.getByRole("alert")).toHaveText(
    "Sem conexão com o servidor. Verifique a internet e tente de novo",
  );
  await expect(senha(page)).toHaveValue(SENHA);
  await page.unroute("**/auth/login");
  await botao(page).click();
  await expect(titulo(page, "Meus chamados")).toBeVisible();
});

test("resposta cortada no login mostra o erro e libera o botão", async ({ page }) => {
  await page.goto("/entrar");
  await page.route("**/auth/login", (rota) => rota.fulfill({ status: 502, contentType: "application/json", body: "" }));
  await preencher(page, "ana");
  await botao(page).click();
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(botao(page)).toBeEnabled();
  await expect(senha(page)).toHaveValue(SENHA);
});

test("sessão vencida com a tela aberta leva ao login e volta", async ({ page, context }) => {
  await page.goto("/ficha/1");
  await entrar(page, "caio");
  await expect(titulo(page, "Ordem de serviço nº 0001")).toBeVisible();
  await context.clearCookies();
  await page.evaluate("document.dispatchEvent(new Event('visibilitychange'))");
  await expect(page).toHaveURL("/entrar?volta=%2Fficha%2F1");
  await entrar(page, "caio");
  await expect(page).toHaveURL("/ficha/1");
});

test("queda da conexão com a tela aberta não tira a pessoa da tela", async ({ page }) => {
  await page.goto("/");
  await entrar(page, "caio");
  await page.route("**/auth/eu", (rota) => rota.abort());
  const falha = page.waitForEvent("requestfailed");
  await page.evaluate("document.dispatchEvent(new Event('visibilitychange'))");
  await falha;
  await expect(titulo(page, "Fila")).toBeVisible();
});

test("sair encerra a sessão, e o Voltar do navegador não reabre a tela", async ({ page }) => {
  await page.goto("/");
  await entrar(page, "renata");
  await page.getByRole("link", { name: "Contas" }).click();
  await expect(titulo(page, "Contas")).toBeVisible();
  await page.getByRole("button", { name: "Sair" }).click();
  await expect(page).toHaveURL("/entrar");
  expect((await page.request.get("/auth/eu")).status()).toBe(401);
  await page.goBack();
  await expect(titulo(page, "Entrar")).toBeVisible();
  await expect(page.getByText("Renata")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Contas" })).toHaveCount(0);
});

test("se não der para sair, a pessoa fica sabendo e continua na tela", async ({ page }) => {
  await page.goto("/");
  await entrar(page, "ana");
  await page.route("**/auth/logout", (rota) => rota.abort());
  await page.getByRole("button", { name: "Sair" }).click();
  await expect(page.getByRole("alert")).toContainText("Sem conexão com o servidor");
  await expect(page.getByRole("button", { name: "Sair" })).toBeFocused();
  await expect(titulo(page, "Meus chamados")).toBeVisible();
});

test("API fora do ar ao abrir: explica e deixa tentar de novo", async ({ page }) => {
  await page.route("**/auth/eu", (rota) => rota.abort());
  await page.goto("/fila");
  await expect(titulo(page, "Sem conexão")).toBeVisible();
  await expect(page.getByText("Verifique a internet")).toBeVisible();
  await page.unroute("**/auth/eu");
  await page.getByRole("button", { name: "Tentar de novo" }).click();
  await expect(titulo(page, "Entrar")).toBeVisible();
  await expect(page).toHaveURL("/entrar?volta=%2Ffila");
});

test("resposta cortada ao abrir: explica em vez de ficar abrindo para sempre", async ({ page }) => {
  await page.route("**/auth/eu", (rota) => rota.fulfill({ contentType: "application/json", body: '{"id":1,"no' }));
  await page.goto("/fila");
  await expect(titulo(page, "Sem conexão")).toBeVisible();
});

test("pelo teclado, tentar de novo avisa a falha, mantém o foco e depois segue para o login", async ({ page }) => {
  await page.route("**/auth/eu", (rota) => rota.abort());
  await page.goto("/fila");
  const tentar = page.getByRole("button", { name: "Tentar de novo" });
  await tentar.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alert")).toHaveText("O servidor ainda não respondeu.");
  await expect(tentar).toBeFocused();
  await page.unroute("**/auth/eu");
  await page.keyboard.press("Enter");
  await expect(titulo(page, "Entrar")).toBeFocused();
});

test("o contraste do botão Sair com o fundo é de pelo menos 4,5:1", async ({ page }) => {
  await page.goto("/");
  await entrar(page, "ana");
  const cor = (elemento: string, propriedade: string) =>
    page.evaluate<string>(`getComputedStyle(${elemento}).${propriedade}`);
  const luz = (rgb: string) => {
    const [r, g, b] = rgb.match(/\d+/g)!.map((n) => {
      const c = Number(n) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
  };
  const fundo = luz(await cor("document.body", "backgroundColor"));
  const texto = luz(await cor("document.querySelector('header button')", "color"));
  expect((Math.max(fundo, texto) + 0.05) / (Math.min(fundo, texto) + 0.05)).toBeGreaterThanOrEqual(4.5);
});

test("um nome parecido com data aparece como foi escrito", async ({ page }) => {
  await comSessao(page, "renata");
  const usuario = { id: 3, nome: "05/12/2026", email: "renata@empresa.com", perfil: "admin", ativo: true };
  await page.route("**/auth/eu", (rota) => rota.fulfill({ json: usuario }));
  await page.goto("/fila");
  await expect(page.getByText("05/12/2026", { exact: true })).toBeVisible();
});

test("dá para entrar só com o teclado", async ({ page }) => {
  await page.goto("/entrar");
  await expect(botao(page)).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(email(page)).toBeFocused();
  await page.keyboard.type("ana@empresa.com");
  await page.keyboard.press("Tab");
  await expect(senha(page)).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(botao(page)).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.type(SENHA);
  await page.keyboard.press("Enter");
  await expect(titulo(page, "Meus chamados")).toBeVisible();
});

test("cabe em um celular", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto("/entrar");
  await expect(botao(page)).toBeVisible();
  expect(await larguraQueSobra(page)).toBeLessThanOrEqual(0);
  await entrar(page, "renata");
  expect(await larguraQueSobra(page)).toBeLessThanOrEqual(0);
});

test("o botão é riscado de novo no foco, menos com movimento reduzido", async ({ page }) => {
  const animacoes = () => page.evaluate("document.getAnimations().length");
  const focar = async () => {
    await page.goto("/entrar");
    await senha(page).focus();
    await page.keyboard.press("Tab");
    await expect(botao(page)).toBeFocused();
  };
  await focar();
  expect(await animacoes()).toBeGreaterThan(0);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await focar();
  expect(await animacoes()).toBe(0);
});
