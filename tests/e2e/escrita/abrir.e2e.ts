import { expect, test, type Page } from "@playwright/test";
import { botaoEntrar, comSessao, preencher, titulo } from "../ajuda";

const problema = (page: Page) => page.getByRole("textbox", { name: "Problema" });
const descricao = (page: Page) => page.getByRole("textbox", { name: "Descrição" });
const botao = (page: Page) => page.getByRole("button", { name: "Abrir chamado" });
const canhoto = (page: Page, nome: string) =>
  page.getByRole("list", { name: "Meus chamados" }).getByRole("link", { name: nome });

const NAO_CONFIRMOU =
  "O servidor não confirmou o envio. Veja em Meus chamados se ele chegou antes de enviar de novo";

test.beforeEach(({ page }) => comSessao(page, "ana"));

async function escrever(page: Page, nome: string, texto = "Descrição do teste") {
  await problema(page).fill(nome);
  await descricao(page).fill(texto);
}

// Quantos chamados da Ana têm este título, segundo a API.
async function gravados(page: Page, nome: string) {
  const todos: { titulo: string; descricao: string }[] = await (await page.request.get("/chamados")).json();
  return todos.filter((c) => c.titulo === nome);
}

const contarEnvios = (page: Page) => {
  const envios: string[] = [];
  page.on("request", (pedido) => pedido.method() === "POST" && envios.push(pedido.url()));
  return envios;
};

test("abre o chamado e mostra o canhoto dele na pilha", async ({ page }) => {
  await page.goto("/abrir");
  await escrever(page, "Abrir pelo front", "Primeira linha\nSegunda linha");
  await botao(page).click();
  await expect(page).toHaveURL("/canhotos");
  await expect(page.getByText(/^Chamado nº \d{4,} aberto\.$/)).toBeVisible();
  await expect(canhoto(page, "Abrir pelo front")).toBeFocused();
  await expect(canhoto(page, "Abrir pelo front")).toContainText("Aberto");
  expect(await gravados(page, "Abrir pelo front")).toMatchObject([{ descricao: "Primeira linha\nSegunda linha" }]);

  // Outro chamado começa do zero, e a frase vale só para a chegada.
  await page.getByRole("link", { name: "Abrir chamado" }).click();
  await expect(problema(page)).toHaveValue("");
  await expect(descricao(page)).toHaveValue("");
  await page.getByRole("link", { name: "Meus chamados" }).click();
  await expect(canhoto(page, "Abrir pelo front")).toBeVisible();
  await expect(page.getByText(/^Chamado nº/)).toHaveCount(0);
});

test("não envia campo vazio e leva ao primeiro que falta", async ({ page }) => {
  await page.goto("/abrir");
  const envios = contarEnvios(page);
  await escrever(page, "  ", " \n ");
  await botao(page).click();
  await expect(problema(page)).toHaveAccessibleDescription("Escreva o problema");
  await expect(problema(page)).toHaveAttribute("aria-invalid", "true");
  await expect(problema(page)).toBeFocused();
  await expect(descricao(page)).toHaveAccessibleDescription("Escreva a descrição");
  await problema(page).fill("Mouse");
  await expect(problema(page)).toHaveAccessibleDescription("");
  await problema(page).press("Enter");
  await expect(descricao(page)).toBeFocused();
  expect(envios).toEqual([]);
});

test("avisa perto do limite, inclusive quando o navegador corta o que foi colado", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/abrir");
  await problema(page).fill("a".repeat(180));
  await expect(problema(page)).toHaveAccessibleDescription("Faltam 20 caracteres");
  await page.evaluate(`navigator.clipboard.writeText("b".repeat(250))`);
  await problema(page).press("ControlOrMeta+a");
  await problema(page).press("ControlOrMeta+v");
  await expect(problema(page)).toHaveValue("b".repeat(200));
  await expect(problema(page)).toHaveAccessibleDescription("Limite de 200 caracteres atingido");
  await expect(page.locator("[aria-live]", { hasText: "Limite de 200" })).toBeVisible();
});

test("clique duplo e Enter repetido abrem um chamado só", async ({ page }) => {
  await page.goto("/abrir");
  await escrever(page, "Clique duplo ao abrir");
  await botao(page).dblclick();
  await expect(canhoto(page, "Clique duplo ao abrir")).toBeVisible();
  await page.goto("/abrir");
  await escrever(page, "Enter repetido");
  await problema(page).focus();
  await page.keyboard.down("Enter");
  await page.keyboard.down("Enter");
  await page.keyboard.up("Enter");
  await expect(canhoto(page, "Enter repetido")).toBeVisible();
  expect(await gravados(page, "Clique duplo ao abrir")).toHaveLength(1);
  expect(await gravados(page, "Enter repetido")).toHaveLength(1);
});

test("marca o campo que a API recusar", async ({ page }) => {
  await page.goto("/abrir");
  await page.route("**/chamados", (rota) =>
    rota.request().method() === "POST"
      ? rota.fulfill({ status: 422, json: { erro: "Dados inválidos", campos: ["descricao"] } })
      : rota.fallback(),
  );
  await escrever(page, "Recusado");
  await botao(page).click();
  await expect(descricao(page)).toHaveAccessibleDescription("Confira este campo");
  await expect(descricao(page)).toHaveAttribute("aria-invalid", "true");
  await expect(descricao(page)).toBeFocused();
  await expect(problema(page)).toHaveAttribute("aria-invalid", "false");
});

test("se o servidor falhar, mantém os textos, e enviar de novo funciona", async ({ page }) => {
  await page.goto("/abrir");
  await page.route("**/chamados", (rota) =>
    rota.request().method() === "POST" ? rota.fulfill({ status: 500, json: { erro: "Erro interno" } }) : rota.fallback(),
  );
  await escrever(page, "Falha do servidor");
  await botao(page).click();
  await expect(page.getByRole("alert")).toHaveText("O servidor não conseguiu responder. Tente de novo");
  await expect(problema(page)).toHaveValue("Falha do servidor");
  await expect(descricao(page)).toHaveValue("Descrição do teste");
  await page.unroute("**/chamados");
  await botao(page).click();
  await expect(canhoto(page, "Falha do servidor")).toBeFocused();
});

test("se a confirmação se perder, reconhece o chamado que foi gravado", async ({ page }) => {
  const lista = page.waitForResponse("**/chamados");
  await page.goto("/abrir");
  await (await lista).finished();
  await page.route("**/chamados", async (rota) => {
    if (rota.request().method() !== "POST") return rota.fallback();
    await rota.fetch();
    await rota.abort();
  });
  await escrever(page, "Confirmação perdida ao abrir");
  await botao(page).click();
  await expect(canhoto(page, "Confirmação perdida ao abrir")).toBeFocused();
  expect(await gravados(page, "Confirmação perdida ao abrir")).toHaveLength(1);
});

test("sem rede, pede para conferir antes de enviar de novo", async ({ page }) => {
  await page.goto("/abrir");
  await page.route("**/chamados", (rota) => rota.abort());
  await escrever(page, "Sem rede ao abrir");
  await botao(page).click();
  await expect(page.getByRole("alert")).toHaveText(NAO_CONFIRMOU);
  await expect(problema(page)).toHaveValue("Sem rede ao abrir");
});

test("abre mesmo que a lista ainda não tenha chegado", async ({ page }) => {
  await page.route("**/chamados", (rota) => (rota.request().method() === "GET" ? undefined : rota.fallback()));
  await page.goto("/abrir");
  await escrever(page, "Lista atrasada");
  await botao(page).click();
  await expect(page).toHaveURL("/canhotos");
  await page.unroute("**/chamados");
  await page.reload();
  await expect(canhoto(page, "Lista atrasada")).toBeVisible();
});

for (const [quem, esperado] of [["ana", "Sessão vencida ao abrir"], ["elisa", ""]] as const) {
  test(`sessão vencida ao enviar: ${quem} entra e o problema está "${esperado}"`, async ({ page, context }) => {
    await page.goto("/abrir");
    await escrever(page, "Sessão vencida ao abrir");
    await context.clearCookies();
    await botao(page).click();
    await expect(titulo(page, "Entrar")).toBeVisible();
    await preencher(page, quem);
    await botaoEntrar(page).click();
    await expect(page).toHaveURL("/abrir");
    await expect(problema(page)).toHaveValue(esperado);
    await expect(descricao(page)).toHaveValue(esperado && "Descrição do teste");
    await expect(page.getByRole("alert")).toHaveCount(0);
  });
}

test("ir a outra tela e voltar mantém os textos", async ({ page }) => {
  await page.goto("/abrir");
  await escrever(page, "Rascunho");
  await page.getByRole("link", { name: "Meus chamados" }).click();
  await expect(titulo(page, "Meus chamados")).toBeVisible();
  await page.getByRole("link", { name: "Abrir chamado" }).click();
  await expect(problema(page)).toHaveValue("Rascunho");
  await expect(descricao(page)).toHaveValue("Descrição do teste");
});

test("quem sai da tela durante o envio fica onde está", async ({ page }) => {
  await page.goto("/abrir");
  let liberar = () => {};
  const liberada = new Promise<void>((pronto) => (liberar = pronto));
  await page.route("**/chamados", async (rota) => {
    if (rota.request().method() !== "POST") return rota.fallback();
    const response = await rota.fetch();
    await liberada;
    await rota.fulfill({ response });
  });
  await escrever(page, "Saiu durante o envio");
  await botao(page).click();
  await expect(botao(page)).toHaveAttribute("aria-disabled", "true");
  await page.getByRole("link", { name: "Trocar senha" }).click();
  await expect(titulo(page, "Trocar senha")).toBeVisible();
  const resposta = page.waitForResponse((r) => r.request().method() === "POST");
  liberar();
  await (await resposta).finished();
  // Dá tempo de uma troca de tela indevida acontecer.
  await page.waitForTimeout(500);
  await expect(page).toHaveURL("/senha");
  await page.getByRole("link", { name: "Abrir chamado" }).click();
  await expect(problema(page)).toHaveValue("");
  await page.getByRole("link", { name: "Meus chamados", exact: true }).click();
  await expect(canhoto(page, "Saiu durante o envio")).toBeVisible();
});

test("a atualização automática não mexe no que a pessoa digita", async ({ page }) => {
  await page.clock.install();
  await page.goto("/abrir");
  await escrever(page, "Digitando");
  await problema(page).focus();
  await problema(page).press("Home");
  await problema(page).press("ArrowRight");
  const consulta = page.waitForResponse("**/chamados");
  await page.clock.runFor(15_000);
  await (await consulta).finished();
  await expect(problema(page)).toBeFocused();
  await expect(problema(page)).toHaveValue("Digitando");
  expect(await problema(page).evaluate((campo: { selectionStart: number }) => campo.selectionStart)).toBe(1);
});

test("nada na tela fala de via interna ou de equipe", async ({ page }) => {
  await page.goto("/abrir");
  await expect(problema(page)).toBeVisible();
  expect(await page.locator("body").innerText()).not.toMatch(/intern|equipe/i);
});

const avisoDeAberto = (page: Page) => page.getByRole("status").filter({ hasText: /Chamado nº \d{4,} aberto\./ });

// Envia, a API grava, e a rede cai antes da confirmação e da conferência. Devolve a função que religa a rede.
async function perderConfirmacaoEConferencia(page: Page, nome: string) {
  const lista = page.waitForResponse("**/chamados");
  await page.goto("/abrir");
  await (await lista).finished();
  await page.route("**/chamados", async (rota) => {
    if (rota.request().method() === "POST") await rota.fetch();
    await rota.abort();
  });
  await escrever(page, nome);
  await botao(page).click();
  await expect(page.getByRole("alert")).toHaveText(NAO_CONFIRMOU);
  return () => page.unroute("**/chamados");
}

test("se a conferência também falhar, enviar de novo não abre outro igual", async ({ page }) => {
  const religar = await perderConfirmacaoEConferencia(page, "Conferência falhou");
  await religar();
  await botao(page).click();
  await expect(canhoto(page, "Conferência falhou")).toBeFocused();
  expect(await gravados(page, "Conferência falhou")).toHaveLength(1);
});

test("ainda sem rede, enviar de novo só repete o aviso", async ({ page }) => {
  await perderConfirmacaoEConferencia(page, "Ainda sem rede");
  const envios = contarEnvios(page);
  await botao(page).click();
  await expect(botao(page)).toHaveAttribute("aria-disabled", "false");
  await expect(page.getByRole("alert")).toHaveText(NAO_CONFIRMOU);
  await expect(problema(page)).toHaveValue("Ainda sem rede");
  expect(envios).toEqual([]);
});

test("quando a lista volta com o chamado, a tela avisa e limpa o formulário", async ({ page }) => {
  await page.clock.install();
  const religar = await perderConfirmacaoEConferencia(page, "Reconhecido depois");
  await religar();
  await page.clock.runFor(15_000);
  await expect(avisoDeAberto(page)).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(problema(page)).toHaveValue("");
  await avisoDeAberto(page).getByRole("link", { name: "Ver em Meus chamados" }).click();
  await expect(canhoto(page, "Reconhecido depois")).toBeVisible();
});

test("o aviso não apaga o que a pessoa já mudou no texto", async ({ page }) => {
  await page.clock.install();
  const religar = await perderConfirmacaoEConferencia(page, "Mudou o texto");
  await problema(page).fill("Mudou o texto, de novo");
  await religar();
  await page.clock.runFor(15_000);
  await expect(avisoDeAberto(page)).toBeVisible();
  await expect(problema(page)).toHaveValue("Mudou o texto, de novo");
});

test("quem sai e volta durante o envio vê que o chamado foi aberto", async ({ page }) => {
  await page.goto("/abrir");
  let liberar = () => {};
  const liberada = new Promise<void>((pronto) => (liberar = pronto));
  await page.route("**/chamados", async (rota) => {
    if (rota.request().method() !== "POST") return rota.fallback();
    const response = await rota.fetch();
    await liberada;
    await rota.fulfill({ response });
  });
  await escrever(page, "Saiu e voltou");
  await botao(page).click();
  await page.getByRole("link", { name: "Trocar senha" }).click();
  await page.getByRole("link", { name: "Abrir chamado" }).click();
  await expect(problema(page)).toHaveValue("Saiu e voltou");
  await expect(botao(page)).toHaveAttribute("aria-disabled", "true");
  liberar();
  await expect(avisoDeAberto(page)).toBeVisible();
  await expect(problema(page)).toHaveValue("");
  await expect(page).toHaveURL("/abrir");
});
