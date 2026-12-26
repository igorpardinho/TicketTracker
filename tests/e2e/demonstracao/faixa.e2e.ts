import { expect, test, type Page } from "@playwright/test";
import { larguraQueSobra, titulo } from "../ajuda";

// Criar e apagar bancos demora mais com os outros testes disputando a máquina.
const CRIAR_BANCO = { timeout: 10_000 };
test.setTimeout(30_000);

const ENTRAR = "**/demonstracao/entrar";
const faixa = (page: Page) => page.getByRole("region", { name: "Demonstração" });
const verComo = (page: Page, nome: string) => faixa(page).getByRole("button", { name: nome });

async function entrarComo(page: Page, nome: "Ana, solicitante" | "Caio, atendente" | "Renata, admin") {
  await page.goto("/entrar");
  await page.getByRole("button", { name: nome }).click();
  await expect(faixa(page)).toBeVisible(CRIAR_BANCO);
}

test("troca de perfil sem perder nada", async ({ page }) => {
  await entrarComo(page, "Ana, solicitante");
  await page.getByRole("link", { name: "Abrir chamado" }).first().click();
  await page.getByLabel("Problema").fill("Projetor sem imagem");
  await page.getByLabel("Descrição").fill("Só aparece a tela azul.");
  await page.getByRole("button", { name: "Abrir chamado" }).click();
  await expect(page).toHaveURL("/canhotos");
  await verComo(page, "Caio").click();
  await expect(page).toHaveURL("/fila");
  await expect(page.getByText("Projetor sem imagem")).toBeVisible();
  await expect(verComo(page, "Caio")).toHaveAttribute("aria-pressed", "true");
});

test("na ficha, continua na mesma ficha se o novo perfil puder vê-la", async ({ page }) => {
  await entrarComo(page, "Caio, atendente");
  await page.getByRole("link", { name: /Monitor piscando/ }).click();
  await expect(titulo(page, /Ordem de serviço/)).toBeVisible();
  const endereco = page.url();
  await verComo(page, "Ana").click();
  await expect(page.getByRole("link", { name: "Voltar para meus chamados" })).toBeVisible();
  await expect(page.getByText("Só de manhã, ao ligar.")).toBeVisible();
  expect(page.url()).toBe(endereco);
});

test("na ficha de outra pessoa, Ana vai para os chamados dela", async ({ page }) => {
  await entrarComo(page, "Caio, atendente");
  await page.getByRole("link", { name: /Sistema de ponto fora do ar/ }).click();
  await expect(titulo(page, /Ordem de serviço/)).toBeVisible();
  await verComo(page, "Ana").click();
  await expect(titulo(page, "Meus chamados")).toBeVisible();
  await expect(page).toHaveURL("/canhotos");
});

test("o perfil atual está marcado e não faz pedido", async ({ page }) => {
  await entrarComo(page, "Caio, atendente");
  await expect(verComo(page, "Caio")).toHaveAttribute("aria-pressed", "true");
  await expect(verComo(page, "Ana")).toHaveAttribute("aria-pressed", "false");
  let pedidos = 0;
  await page.route(ENTRAR, (rota) => {
    pedidos += 1;
    return rota.continue();
  });
  await verComo(page, "Caio").click();
  await page.waitForTimeout(200);
  expect(pedidos).toBe(0);
});

test("durante a troca, um segundo clique não faz outro pedido", async ({ page }) => {
  await entrarComo(page, "Caio, atendente");
  let pedidos = 0;
  const { promise: espera, resolve: soltar } = Promise.withResolvers<void>();
  await page.route(ENTRAR, async (rota) => {
    pedidos += 1;
    await espera;
    await rota.continue();
  });
  await verComo(page, "Ana").click();
  await expect(verComo(page, "Renata")).toBeDisabled();
  await verComo(page, "Renata").dispatchEvent("click");
  soltar();
  await expect(titulo(page, "Meus chamados")).toBeVisible();
  expect(pedidos).toBe(1);
});

test("com uma conta sem botão, nenhum perfil fica marcado, e dá para trocar", async ({ page }) => {
  await entrarComo(page, "Ana, solicitante");
  await page.getByRole("button", { name: "Sair" }).click();
  await page.getByRole("button", { name: "Entrar com e-mail e senha" }).click();
  await page.getByLabel("E-mail").fill("bruno@exemplo.com");
  await page.getByLabel("Senha").fill("demonstracao");
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(verComo(page, "Ana")).toHaveAttribute("aria-pressed", "false");
  await verComo(page, "Ana").click();
  await expect(verComo(page, "Ana")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("Monitor piscando")).toBeVisible();
});

test("diz quanto falta para a visita sumir, em qualquer tela", async ({ page }) => {
  await entrarComo(page, "Renata, admin");
  await expect(faixa(page).getByText(/^Some em 2[34] h$/)).toBeVisible();
  await page.getByRole("link", { name: "Contas" }).click();
  await expect(titulo(page, "Contas")).toBeVisible();
  await expect(faixa(page).getByText(/^Some em 2[34] h$/)).toBeVisible();
});

test("vencido o prazo com a tela aberta, volta para a capa", async ({ page, context }) => {
  await page.clock.install();
  await entrarComo(page, "Ana, solicitante");
  await expect(faixa(page).getByText(/^Some em/)).toBeVisible();
  await context.clearCookies({ name: "sessao" });
  // Sem as consultas da tela, quem percebe é a faixa.
  await page.route(/\/chamados$/, (rota) => rota.abort());
  await page.clock.fastForward("24:01:00");
  await expect(page.getByRole("button", { name: "Ana, solicitante" })).toBeVisible();
});

test("se o perfil foi desativado, diz o motivo e continua como estava", async ({ page }) => {
  await entrarComo(page, "Renata, admin");
  const contas: { id: number; nome: string }[] = await (await page.request.get("/usuarios")).json();
  const caio = contas.find(({ nome }) => nome === "Caio")!;
  expect((await page.request.patch(`/usuarios/${caio.id}/ativo`, { data: { ativo: false } })).ok()).toBe(true);
  await verComo(page, "Caio").click();
  await expect(faixa(page).getByRole("alert")).toContainText("A conta de Caio foi desativada nesta demonstração");
  await expect(verComo(page, "Renata")).toHaveAttribute("aria-pressed", "true");
  await expect(verComo(page, "Ana")).toBeEnabled();
});

test("dá para trocar só com o teclado, com o foco visível", async ({ page }) => {
  await entrarComo(page, "Ana, solicitante");
  await expect(titulo(page, "Meus chamados")).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  while (!(await verComo(page, "Caio").evaluate((botao) => botao === botao.ownerDocument.activeElement))) {
    await page.keyboard.press("Shift+Tab");
  }
  await expect(verComo(page, "Caio")).not.toHaveCSS("outline-style", "none");
  await page.keyboard.press("Enter");
  await expect(titulo(page, "Fila")).toBeFocused();
});

test("cabe em um celular, acima do cabeçalho", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await entrarComo(page, "Caio, atendente");
  await expect(faixa(page).getByText(/^Some em/)).toBeVisible();
  expect(await larguraQueSobra(page)).toBeLessThanOrEqual(0);
  const daFaixa = (await faixa(page).boundingBox())!;
  // Duas linhas.
  expect(daFaixa.height).toBeLessThan(85);
  const doCabecalho = (await page.getByRole("banner").boundingBox())!;
  expect(daFaixa.y + daFaixa.height).toBeLessThanOrEqual(doCabecalho.y + 1);
});

const recomecar = (page: Page) => faixa(page).getByRole("button", { name: "Recomeçar", exact: true });
const confirmar = (page: Page) => faixa(page).getByRole("button", { name: "Apagar tudo e recomeçar?" });
const RECOMECAR = "**/demonstracao/recomecar";
const voltarAAba = (page: Page) => page.evaluate("document.dispatchEvent(new Event('visibilitychange'))");

const terminar = (page: Page) =>
  expect(faixa(page).getByRole("button", { name: "Preparando o seu espaço..." })).toHaveCount(0, CRIAR_BANCO);

async function abrirFicha(page: Page) {
  await page.getByRole("link", { name: /Monitor piscando/ }).click();
  await expect(titulo(page, /Ordem de serviço/)).toBeVisible();
}

async function escrever(page: Page, texto: string) {
  await abrirFicha(page);
  await page.getByRole("textbox").fill(texto);
}

test("recomeçar pede confirmação no próprio botão, e dá para desistir", async ({ page }) => {
  await entrarComo(page, "Ana, solicitante");
  let pedidos = 0;
  await page.route(RECOMECAR, (rota) => {
    pedidos += 1;
    return rota.continue();
  });
  await recomecar(page).click();
  await expect(confirmar(page)).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(recomecar(page)).toBeFocused();
  await recomecar(page).click();
  await expect(confirmar(page)).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(recomecar(page)).toBeVisible();
  expect(pedidos).toBe(0);
});

test("enquanto recomeça, diz o que está acontecendo e trava a faixa", async ({ page }) => {
  await entrarComo(page, "Ana, solicitante");
  const { promise: espera, resolve: soltar } = Promise.withResolvers<void>();
  await page.route(RECOMECAR, async (rota) => {
    await espera;
    await rota.continue();
  });
  await recomecar(page).click();
  await confirmar(page).click();
  await expect(faixa(page).getByRole("button", { name: "Preparando o seu espaço..." })).toBeDisabled();
  await expect(verComo(page, "Caio")).toBeDisabled();
  soltar();
  await expect(recomecar(page)).toBeEnabled(CRIAR_BANCO);
});

test("um clique duplo em recomeçar não confirma sozinho", async ({ page }) => {
  await entrarComo(page, "Ana, solicitante");
  let pedidos = 0;
  await page.route(RECOMECAR, (rota) => {
    pedidos += 1;
    return rota.continue();
  });
  await recomecar(page).dblclick();
  await expect(confirmar(page)).toBeVisible();
  await page.waitForTimeout(200);
  expect(pedidos).toBe(0);
});

test("recomeçar apaga tudo e mantém o perfil", async ({ page }) => {
  await entrarComo(page, "Ana, solicitante");
  const aberto = await page.request.post("/chamados", { data: { titulo: "Vai sumir", descricao: "x" } });
  expect(aberto.status()).toBe(201);
  await escrever(page, "Rascunho que some");
  await recomecar(page).click();
  await confirmar(page).click();
  await terminar(page);
  await expect(titulo(page, "Meus chamados")).toBeVisible();
  await expect(page).toHaveURL("/canhotos");
  await expect(verComo(page, "Ana")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("Monitor piscando")).toBeVisible();
  await expect(page.getByText("Vai sumir")).toHaveCount(0);
  await expect(recomecar(page)).toBeVisible();
  await abrirFicha(page);
  await expect(page.getByRole("textbox")).toHaveValue("");
});

test("recomeçar na própria tela inicial refaz a lista", async ({ page }) => {
  await entrarComo(page, "Ana, solicitante");
  await page.request.post("/chamados", { data: { titulo: "Vai sumir", descricao: "x" } });
  await page.reload();
  await expect(page.getByText("Vai sumir")).toBeVisible();
  await recomecar(page).click();
  await confirmar(page).click();
  await terminar(page);
  await expect(page.getByText("Vai sumir")).toHaveCount(0);
  await expect(page.getByText("Monitor piscando")).toBeVisible();
});

test("se passou do limite, diz quanto esperar e nada se perde", async ({ page }) => {
  await entrarComo(page, "Ana, solicitante");
  await escrever(page, "Ainda não enviei");
  await page.route(RECOMECAR, (rota) => rota.fulfill({ status: 429, headers: { "retry-after": "600" }, json: { erro: "x" } }));
  await recomecar(page).click();
  await confirmar(page).click();
  await terminar(page);
  await expect(faixa(page).getByRole("alert")).toHaveText("Muitas tentativas. Tente de novo em 10 minutos");
  await expect(recomecar(page)).toBeEnabled();
  await expect(page.getByRole("textbox")).toHaveValue("Ainda não enviei");
});

test("se a visita foi trocada, mas a resposta falhou, o que ficou da anterior some", async ({ page }) => {
  await entrarComo(page, "Ana, solicitante");
  await escrever(page, "Escrito na visita anterior");
  await page.route(RECOMECAR, async (rota) => rota.fulfill({ response: await rota.fetch(), status: 500 }));
  await recomecar(page).click();
  await confirmar(page).click();
  await terminar(page);
  // Recomeçou de verdade, então não há erro a mostrar.
  await expect(titulo(page, "Meus chamados")).toBeVisible();
  await expect(recomecar(page)).toBeEnabled();
  await expect(faixa(page).getByRole("alert")).toHaveCount(0);
  await abrirFicha(page);
  await expect(page.getByRole("textbox")).toHaveValue("");
});

test("recomeçada em uma aba, a visita também muda na outra", async ({ page, context }) => {
  await entrarComo(page, "Ana, solicitante");
  await expect(faixa(page).getByText(/^Some em/)).toBeVisible();
  await escrever(page, "Escrito na visita anterior");
  const outra = await context.newPage();
  await outra.goto("/canhotos");
  await recomecar(outra).click();
  await confirmar(outra).click();
  await terminar(outra);
  await expect(titulo(outra, "Meus chamados")).toBeVisible();
  await expect(recomecar(outra)).toBeEnabled();
  await voltarAAba(page);
  await expect(page.getByRole("textbox")).toHaveValue("");
  // A tela continua funcionando na visita nova.
  await page.getByRole("textbox").fill("Já na visita nova");
  await page.getByRole("button", { name: "Responder" }).click();
  await expect(page.getByText("Já na visita nova")).toBeVisible();
  await expect(page.getByRole("textbox")).toHaveValue("");
});

test("se a visita acabou no servidor, recomeçar leva à capa", async ({ page, context }) => {
  await entrarComo(page, "Ana, solicitante");
  await context.clearCookies();
  await recomecar(page).click();
  await confirmar(page).click();
  await terminar(page);
  await expect(page.getByRole("button", { name: "Ana, solicitante" })).toBeVisible();
  await expect(faixa(page)).toHaveCount(0);
});

test("se a visita acabou no servidor, Ver como não leva rascunhos para a nova", async ({ page, context }) => {
  await entrarComo(page, "Ana, solicitante");
  await expect(faixa(page).getByText(/^Some em/)).toBeVisible();
  await escrever(page, "Escrito na visita anterior");
  await context.clearCookies();
  await verComo(page, "Caio").click();
  await expect(verComo(page, "Caio")).toHaveAttribute("aria-pressed", "true", CRIAR_BANCO);
  await verComo(page, "Ana").click();
  await expect(verComo(page, "Ana")).toHaveAttribute("aria-pressed", "true");
  if (!page.url().includes("/ficha/")) await abrirFicha(page);
  await expect(page.getByRole("textbox")).toHaveValue("");
});

test("na mesma visita, trocar de perfil e voltar mantém o rascunho", async ({ page }) => {
  await entrarComo(page, "Ana, solicitante");
  await escrever(page, "Ainda não enviei");
  await verComo(page, "Caio").click();
  await expect(verComo(page, "Caio")).toHaveAttribute("aria-pressed", "true");
  await verComo(page, "Ana").click();
  await expect(page.getByRole("textbox", { name: "Sua resposta" })).toHaveValue("Ainda não enviei");
});

const SITUACAO = /\/demonstracao$/;

test("mesmo já sabendo que a visita acabou, Ver como não leva rascunhos para a nova", async ({ page, context }) => {
  await entrarComo(page, "Ana, solicitante");
  await expect(faixa(page).getByText(/^Some em/)).toBeVisible();
  await escrever(page, "Escrito na visita anterior");
  await context.clearCookies();
  // Só a faixa consegue resposta: a tela ainda não sabe que a sessão acabou.
  await page.route("**/auth/eu", (rota) => rota.abort());
  await page.route(/\/chamados(\/|$)/, (rota) => rota.abort());
  const situacao = page.waitForResponse(SITUACAO);
  await voltarAAba(page);
  await (await situacao).finished();
  await expect(faixa(page).getByText(/^Some em/)).toHaveCount(0);
  await page.unroute("**/auth/eu");
  await page.unroute(/\/chamados(\/|$)/);
  await verComo(page, "Caio").click();
  await expect(verComo(page, "Caio")).toHaveAttribute("aria-pressed", "true", CRIAR_BANCO);
  await verComo(page, "Ana").click();
  await expect(titulo(page, "Meus chamados")).toBeVisible();
  await abrirFicha(page);
  await expect(page.getByRole("textbox", { name: "Sua resposta" })).toHaveValue("");
});

test("se a tela descobre o fim da visita durante a troca, a troca termina mesmo assim", async ({ page, context }) => {
  await entrarComo(page, "Ana, solicitante");
  await expect(faixa(page).getByText(/^Some em/)).toBeVisible();
  const { promise: espera, resolve: soltar } = Promise.withResolvers<void>();
  await page.route(ENTRAR, async (rota) => {
    await espera;
    await rota.continue();
  });
  await context.clearCookies();
  await verComo(page, "Caio").click();
  await voltarAAba(page);
  await expect(page.getByText("Entre e mexa à vontade")).toBeVisible();
  soltar();
  await expect(titulo(page, "Fila")).toBeVisible(CRIAR_BANCO);
  await expect(verComo(page, "Caio")).toHaveAttribute("aria-pressed", "true");
});

test("na capa, uma visita criada em outra aba não recebe rascunhos da anterior", async ({ page, context }) => {
  await entrarComo(page, "Ana, solicitante");
  await expect(faixa(page).getByText(/^Some em/)).toBeVisible();
  await escrever(page, "Escrito na visita anterior");
  await context.clearCookies();
  await voltarAAba(page);
  await expect(page.getByText("Entre e mexa à vontade")).toBeVisible();
  const outra = await context.newPage();
  await entrarComo(outra, "Caio, atendente");
  await outra.getByRole("button", { name: "Sair" }).click();
  await expect(outra.getByText("Sua demonstração continua")).toBeVisible();
  await voltarAAba(page);
  await expect(page.getByText("Sua demonstração continua")).toBeVisible();
  await page.getByRole("button", { name: "Ana, solicitante" }).click();
  await expect(titulo(page, /Ordem de serviço/)).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Sua resposta" })).toHaveValue("");
});

test("se Ver como cria outra visita, começa pela tela inicial, e não por uma ficha que sumiu", async ({ page, context }) => {
  await entrarComo(page, "Ana, solicitante");
  await expect(faixa(page).getByText(/^Some em/)).toBeVisible();
  await page.request.post("/chamados", { data: { titulo: "Só da visita anterior", descricao: "x" } });
  await page.goto("/ficha/15");
  await expect(page.getByText("Só da visita anterior")).toBeVisible();
  await expect(faixa(page).getByText(/^Some em/)).toBeVisible();
  await context.clearCookies();
  await verComo(page, "Caio").click();
  await expect(titulo(page, "Fila")).toBeVisible(CRIAR_BANCO);
});
