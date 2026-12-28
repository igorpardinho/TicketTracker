import { expect, test, type Page } from "@playwright/test";
import { abrirChamado, alcancaveis, anotarAnimacoes, botaoEntrar, chamarComo, comSessao, preencher, puxarVia, titulo } from "../ajuda";

const branca = (page: Page) => page.getByRole("region", { name: /^(Via do solicitante|Ordem de serviço)$/ });
const amarela = (page: Page) => page.getByRole("region", { name: "Via interna" });
const resposta = (page: Page) => page.getByRole("textbox", { name: "Resposta para Ana" });
const anotacao = (page: Page) => page.getByRole("textbox", { name: "Anotação para a equipe" });
const responder = (page: Page) => page.getByRole("button", { name: "Responder" });
const anotar = (page: Page) => page.getByRole("button", { name: "Anotar" });

const FECHADO = "Este chamado foi fechado e não recebe comentários.";
const NAO_CONFIRMOU = "O servidor não confirmou o envio. Pode enviar de novo: nada será repetido";
const FECHOU_ANTES = "O chamado foi fechado. Veja na conversa se a sua mensagem chegou antes";
const JA_ENVIADO = "O texto anterior já tinha sido enviado. Para enviar também este, envie de novo";

async function abrirComo(page: Page, nome: string, id: number) {
  await comSessao(page, nome);
  await page.goto(`/ficha/${id}`);
  await expect(branca(page).getByText("Descrição do teste")).toBeVisible();
}

// Grava o comentário, faz o que mais acontecer nesse meio-tempo e perde a confirmação. Devolve a função que religa a rede.
async function perderConfirmacao(page: Page, texto: string, enquantoIsso = async () => {}) {
  await page.route("**/comentarios", async (rota) => {
    if (rota.request().method() !== "POST") return rota.fallback();
    await rota.fetch();
    await enquantoIsso();
    await rota.abort();
  });
  await resposta(page).fill(texto);
  await responder(page).click();
  return () => page.unroute("**/comentarios");
}

const fechar = (id: number) => chamarComo("renata", "patch", `/chamados/${id}/status`, { status: "fechado" });

// Grava o comentário, mas segura a resposta até o teste liberar. Com `status`, ela chega como falha.
async function segurarEnvio(page: Page, status?: number) {
  let liberar = () => {};
  const liberada = new Promise<void>((pronto) => (liberar = pronto));
  await page.route("**/comentarios", async (rota) => {
    if (rota.request().method() !== "POST") return rota.fallback();
    const response = status ? undefined : await rota.fetch();
    await liberada;
    await rota.fulfill(response ? { response } : { status, json: { erro: "Erro interno" } });
  });
  return () => liberar();
}

test("a equipe responde na branca, e a cópia chega à amarela", async ({ page }) => {
  await abrirComo(page, "caio", await abrirChamado("Responder"));
  await resposta(page).fill("Já estou\nolhando.");
  await responder(page).click();
  await expect(branca(page).getByRole("listitem")).toContainText(["olhando."]);
  await expect(resposta(page)).toHaveValue("");
  await expect(resposta(page)).toBeFocused();
  await expect(page.locator("[aria-live]", { hasText: "Resposta enviada" })).toBeVisible();
  await puxarVia(page);
  await expect(amarela(page).getByRole("listitem")).toContainText(["olhando."]);
});

test("a anotação fica só na amarela", async ({ page }) => {
  const id = await abrirChamado("Anotar");
  await abrirComo(page, "caio", id);
  await puxarVia(page);
  await anotacao(page).fill("Trocar o rolete.");
  await anotar(page).click();
  await expect(amarela(page).getByRole("listitem")).toContainText(["Trocar o rolete."]);
  await expect(amarela(page).getByRole("listitem")).toContainText(["só para a equipe"]);
  await expect(branca(page).getByRole("listitem")).toHaveCount(0);
  await comSessao(page, "ana");
  const conversa = await page.request.get(`/chamados/${id}/comentarios`);
  expect(await conversa.json()).toEqual([]);
});

test("o solicitante responde, sem menção à outra via", async ({ page }) => {
  await abrirComo(page, "ana", await abrirChamado("Solicitante responde"));
  await page.getByRole("textbox", { name: "Sua resposta" }).fill("Só de manhã.");
  await responder(page).click();
  await expect(branca(page).getByRole("listitem")).toContainText(["Só de manhã."]);
  await expect(page.getByRole("textbox")).toHaveCount(1);
  expect(await page.locator("body").innerText()).not.toMatch(/intern|equipe/i);
});

test("não envia texto vazio", async ({ page }) => {
  await abrirComo(page, "caio", await abrirChamado("Vazio"));
  let envios = 0;
  page.on("request", (pedido) => (envios += pedido.method() === "POST" ? 1 : 0));
  await resposta(page).fill("  \n ");
  await responder(page).click();
  await expect(resposta(page)).toHaveAccessibleDescription("Escreva antes de enviar");
  await expect(resposta(page)).toBeFocused();
  await resposta(page).fill("a");
  await expect(resposta(page)).toHaveAccessibleDescription("");
  expect(envios).toBe(0);
});

test("aceita até 5.000 caracteres", async ({ page }) => {
  await abrirComo(page, "caio", await abrirChamado("Longa"));
  await resposta(page).fill("a".repeat(5_000));
  await resposta(page).press("End");
  await resposta(page).pressSequentially("b");
  await expect(resposta(page)).toHaveValue("a".repeat(5_000));
  await responder(page).click();
  await expect(branca(page).getByRole("listitem")).toHaveCount(1);
});

test("clique duplo envia uma vez", async ({ page }) => {
  const id = await abrirChamado("Clique duplo");
  await abrirComo(page, "caio", id);
  await resposta(page).fill("Uma vez só.");
  await responder(page).dblclick();
  await expect(resposta(page)).toHaveValue("");
  const conversa = await page.request.get(`/chamados/${id}/comentarios`);
  expect(await conversa.json()).toHaveLength(1);
});

test("se o servidor falhar, mostra o erro e mantém o texto", async ({ page }) => {
  await abrirComo(page, "caio", await abrirChamado("Erro 500"));
  await page.route("**/comentarios", (rota) =>
    rota.request().method() === "POST" ? rota.fulfill({ status: 500, json: { erro: "Erro interno" } }) : rota.fallback(),
  );
  await resposta(page).fill("Não perca isto.");
  await responder(page).click();
  await expect(page.getByRole("alert")).toHaveText("O servidor não conseguiu responder. Tente de novo");
  await expect(resposta(page)).toHaveValue("Não perca isto.");
});

test("se a confirmação se perder, mostra a conversa atual, e enviar de novo não repete", async ({ page }) => {
  await abrirComo(page, "caio", await abrirChamado("Confirmação perdida"));
  await page.route("**/comentarios", async (rota) => {
    if (rota.request().method() !== "POST") return rota.fallback();
    await rota.fetch();
    await rota.abort();
  });
  await resposta(page).fill("Chegou?");
  await responder(page).click();
  await expect(page.getByRole("alert")).toHaveText(NAO_CONFIRMOU);
  await expect(resposta(page)).toHaveValue("Chegou?");
  await expect(branca(page).getByRole("listitem")).toContainText(["Chegou?"]);
  await page.unroute("**/comentarios");
  await responder(page).click();
  await expect(resposta(page)).toHaveValue("");
  await expect(branca(page).getByRole("listitem")).toHaveCount(1);
});

test("resposta mudada depois de uma confirmação perdida: avisa, mantém o texto, e enviar outra vez grava", async ({ page }) => {
  await abrirComo(page, "caio", await abrirChamado("Mudou a resposta"));
  const religar = await perderConfirmacao(page, "Primeira");
  await expect(page.getByRole("alert")).toHaveText(NAO_CONFIRMOU);
  await religar();
  await resposta(page).fill("Segunda");
  await responder(page).click();
  await expect(page.getByRole("alert")).toHaveText(JA_ENVIADO);
  await expect(resposta(page)).toHaveValue("Segunda");
  await expect(branca(page).getByRole("listitem")).toHaveCount(1);
  await responder(page).click();
  await expect(resposta(page)).toHaveValue("");
  await expect(branca(page).getByRole("listitem")).toContainText(["Primeira", "Segunda"]);
});

test("se o chamado fechar enquanto a confirmação se perde, o aviso manda ver a conversa", async ({ page }) => {
  const id = await abrirChamado("Fechou sem confirmar", "resolvido");
  await abrirComo(page, "caio", id);
  await perderConfirmacao(page, "Chegou?", async () => void (await fechar(id)));
  await expect(page.getByRole("alert")).toHaveText(FECHOU_ANTES);
  await expect(responder(page)).toHaveCount(0);
  await expect(branca(page).getByRole("listitem")).toContainText(["Chegou?"]);
});

test("se o chamado fechar antes do reenvio com outro texto, o aviso manda ver a conversa", async ({ page }) => {
  const id = await abrirChamado("Fechou antes do reenvio", "resolvido");
  await abrirComo(page, "caio", id);
  const religar = await perderConfirmacao(page, "Primeira");
  await expect(page.getByRole("alert")).toHaveText(NAO_CONFIRMOU);
  await religar();
  await resposta(page).fill("Segunda");
  await fechar(id);
  await responder(page).click();
  await expect(page.getByRole("alert")).toHaveText(FECHOU_ANTES);
  await expect(resposta(page)).toHaveValue("Segunda");
});

test("a resposta reenviada fica no lugar dela na conversa", async ({ page }) => {
  const id = await abrirChamado("Ordem no reenvio");
  await abrirComo(page, "caio", id);
  const religar = await perderConfirmacao(page, "Do Caio", async () => {
    await chamarComo("ana", "post", `/chamados/${id}/comentarios`, { texto: "Da Ana" });
  });
  await expect(branca(page).getByRole("listitem")).toContainText(["Do Caio", "Da Ana"]);
  await religar();
  // Sem novas consultas, só vale o que a resposta do envio fez na tela.
  await page.route("**/comentarios", (rota) => (rota.request().method() === "GET" ? rota.abort() : rota.fallback()));
  await responder(page).click();
  await expect(resposta(page)).toHaveValue("");
  await expect(branca(page).getByRole("listitem")).toContainText(["Do Caio", "Da Ana"]);
});

test("sessão vencida no reenvio: a mesma pessoa volta e a resposta não se repete", async ({ page, context }) => {
  await abrirComo(page, "caio", await abrirChamado("Sessão vencida no reenvio da resposta"));
  const religar = await perderConfirmacao(page, "Uma vez só");
  await expect(page.getByRole("alert")).toHaveText(NAO_CONFIRMOU);
  await religar();
  await context.clearCookies();
  await responder(page).click();
  await expect(titulo(page, "Entrar")).toBeVisible();
  await preencher(page, "caio");
  await botaoEntrar(page).click();
  await expect(resposta(page)).toHaveValue("Uma vez só");
  await responder(page).click();
  await expect(resposta(page)).toHaveValue("");
  await expect(branca(page).getByRole("listitem")).toHaveCount(1);
});

test("uma consulta que começou antes do envio não apaga a resposta", async ({ page }) => {
  await page.clock.install();
  await abrirComo(page, "caio", await abrirChamado("Consulta antiga"));
  let consultas = 0;
  let liberar = () => {};
  const liberada = new Promise<void>((pronto) => (liberar = pronto));
  await page.route("**/comentarios", async (rota) => {
    if (rota.request().method() !== "GET") return rota.fallback();
    // Só a primeira responde, com o que havia antes do envio.
    if (++consultas > 1) return;
    const antiga = await rota.fetch();
    await liberada;
    await rota.fulfill({ response: antiga });
  });
  await page.clock.runFor(15_000);
  await expect.poll(() => consultas).toBe(1);
  await resposta(page).fill("Fico aqui.");
  await responder(page).click();
  await expect(branca(page).getByText("Fico aqui.")).toBeVisible();
  const chegou = page.waitForResponse("**/comentarios");
  liberar();
  await chegou;
  await page.waitForTimeout(200);
  await expect(branca(page).getByText("Fico aqui.")).toBeVisible();
});

test("a atualização automática não atrapalha quem digita", async ({ page }) => {
  await page.clock.install();
  const id = await abrirChamado("Digitando");
  await abrirComo(page, "caio", id);
  await resposta(page).fill("começo fim");
  for (let i = 0; i < 4; i++) await page.keyboard.press("ArrowLeft");
  await chamarComo("ana", "post", `/chamados/${id}/comentarios`, { texto: "Mais um detalhe." });
  await page.clock.runFor(15_000);
  await expect(branca(page).getByText("Mais um detalhe.")).toBeVisible();
  await expect(resposta(page)).toBeFocused();
  await page.keyboard.type(" meio");
  await expect(resposta(page)).toHaveValue("começo meio fim");
});

test("o que não foi enviado continua lá ao ir à fila e voltar", async ({ page }) => {
  await abrirComo(page, "caio", await abrirChamado("Rascunho"));
  await resposta(page).fill("resposta pela metade");
  await puxarVia(page);
  await anotacao(page).fill("anotação pela metade");
  await page.getByRole("link", { name: "Voltar para a fila" }).click();
  await expect(titulo(page, "Fila")).toBeVisible();
  await page.goBack();
  await expect(resposta(page)).toHaveValue("resposta pela metade");
  await expect(anotacao(page)).toHaveValue("anotação pela metade");
});

for (const [nome, esperado] of [["caio", "texto longo"], ["renata", ""]] as const) {
  test(`se a sessão vencer ao enviar e ${nome} entrar, o campo tem "${esperado}"`, async ({ page, context }) => {
    const id = await abrirChamado(`Sessão vencida ${nome}`);
    await abrirComo(page, "caio", id);
    await resposta(page).fill("texto longo");
    await context.clearCookies();
    await responder(page).click();
    await expect(titulo(page, "Entrar")).toBeVisible();
    await preencher(page, nome);
    await botaoEntrar(page).click();
    await expect(page).toHaveURL(`/ficha/${id}`);
    await expect(resposta(page)).toHaveValue(esperado);
  });
}

test("sair da conta apaga o que não foi enviado", async ({ page }) => {
  const id = await abrirChamado("Sair apaga");
  await abrirComo(page, "caio", id);
  await resposta(page).fill("segredo");
  await page.getByRole("link", { name: "Trocar senha" }).click();
  await page.getByRole("button", { name: "Sair" }).click();
  await expect(titulo(page, "Entrar")).toBeVisible();
  await preencher(page, "caio");
  await botaoEntrar(page).click();
  await expect(titulo(page, "Fila")).toBeVisible();
  await page.goBack();
  await expect(resposta(page)).toHaveValue("");
});

for (const nome of ["caio", "ana"]) {
  test(`chamado fechado não oferece resposta para ${nome}`, async ({ page }) => {
    await abrirComo(page, nome, await abrirChamado(`Fechado ${nome}`, "fechado"));
    await expect(page.getByText(FECHADO)).toBeVisible();
    await expect(page.getByRole("textbox")).toHaveCount(0);
    await expect(branca(page).getByRole("button")).toHaveCount(0);
  });
}

test("se fecharem o chamado durante a digitação, o texto fica para copiar", async ({ page }) => {
  await page.clock.install();
  const id = await abrirChamado("Fecharam", "resolvido");
  await abrirComo(page, "caio", id);
  await resposta(page).fill("quase pronto");
  await chamarComo("renata", "patch", `/chamados/${id}/status`, { status: "fechado" });
  await page.clock.runFor(15_000);
  await expect(page.getByText(FECHADO)).toBeVisible();
  await expect(resposta(page)).toHaveValue("quase pronto");
  await expect(resposta(page)).not.toBeEditable();
  await expect(responder(page)).toHaveCount(0);
  await expect(anotacao(page)).toHaveCount(0);
});

test("enviar para um chamado que acabou de fechar mostra o motivo", async ({ page }) => {
  const id = await abrirChamado("Fechou antes", "resolvido");
  await abrirComo(page, "caio", id);
  await resposta(page).fill("tarde demais");
  await chamarComo("renata", "patch", `/chamados/${id}/status`, { status: "fechado" });
  await responder(page).click();
  await expect(page.getByRole("alert")).toHaveText("Um chamado fechado não recebe comentários");
  await expect(page.getByText(FECHADO)).toBeVisible();
  await expect(resposta(page)).toHaveValue("tarde demais");
});

test("responder com a via interna guardada faz a borda dela pular", async ({ page }) => {
  await abrirComo(page, "caio", await abrirChamado("Pulo"));
  await page.evaluate(`(() => {
    const folha = document.querySelector("[aria-label='Via interna']");
    window.posicoes = [];
    const anotar = () => { posicoes.push(folha.getBoundingClientRect().x); requestAnimationFrame(anotar); };
    anotar();
  })()`);
  await resposta(page).fill("Chegou a cópia.");
  await responder(page).click();
  await expect(branca(page).getByRole("listitem")).toHaveCount(1);
  await page.waitForTimeout(900);
  const posicoes = await page.evaluate<number[]>("posicoes");
  expect(Math.max(...posicoes) - posicoes[0]!).toBeGreaterThan(5);
  expect(Math.abs(posicoes.at(-1)! - posicoes[0]!)).toBeLessThan(1);
});

test("o fim do envio não tira o foco de quem já escreve na outra via", async ({ page }) => {
  await abrirComo(page, "caio", await abrirChamado("Foco"));
  await puxarVia(page);
  const liberar = await segurarEnvio(page);
  await resposta(page).fill("Vou ver.");
  await responder(page).click();
  await anotacao(page).click();
  await page.keyboard.type("nota ");
  liberar();
  await expect(branca(page).getByRole("listitem")).toHaveCount(1);
  await expect(resposta(page)).toHaveValue("");
  await page.keyboard.type("interna");
  await expect(anotacao(page)).toHaveValue("nota interna");
  await expect(resposta(page)).toHaveValue("");
});

test("o fim do envio não rola a página de quem foi reler o começo", async ({ page }) => {
  const id = await abrirChamado("Rolagem");
  await chamarComo("ana", "post", `/chamados/${id}/comentarios`, { texto: "linha\n".repeat(80) });
  await abrirComo(page, "caio", id);
  const liberar = await segurarEnvio(page);
  await resposta(page).fill("Vou ver.");
  await responder(page).click();
  await page.evaluate("scrollTo(0, 0)");
  liberar();
  await expect(branca(page).getByRole("listitem")).toHaveCount(2);
  await expect(resposta(page)).toBeFocused();
  expect(await page.evaluate<number>("scrollY")).toBe(0);
});

test("sem confirmação, só dá para reenviar com a conversa já atualizada", async ({ page }) => {
  await abrirComo(page, "caio", await abrirChamado("Conferir antes"));
  let liberar = () => {};
  const liberada = new Promise<void>((pronto) => (liberar = pronto));
  await page.route("**/comentarios", async (rota) => {
    if (rota.request().method() === "POST") {
      await rota.fetch();
      return rota.abort();
    }
    await liberada;
    await rota.continue();
  });
  await resposta(page).fill("Chegou?");
  await responder(page).click();
  await page.waitForTimeout(500);
  await expect(responder(page)).toHaveAttribute("aria-disabled", "true");
  await expect(page.getByRole("alert")).toHaveCount(0);
  liberar();
  await expect(page.getByRole("alert")).toHaveText(NAO_CONFIRMOU);
  await expect(branca(page).getByRole("listitem")).toContainText(["Chegou?"]);
  await expect(responder(page)).toHaveAttribute("aria-disabled", "false");
});

test("se nem a conversa puder ser atualizada, o aviso é o mesmo", async ({ page }) => {
  await abrirComo(page, "caio", await abrirChamado("Rede caiu"));
  await page.route("**/comentarios", (rota) => rota.abort());
  await resposta(page).fill("Chegou?");
  await responder(page).click();
  await expect(page.getByRole("alert")).toHaveText(NAO_CONFIRMOU);
  await expect(resposta(page)).toHaveValue("Chegou?");
});

test("sair da ficha e voltar durante o envio não deixa repetir", async ({ page }) => {
  const id = await abrirChamado("Ida e volta");
  await abrirComo(page, "caio", id);
  const liberar = await segurarEnvio(page);
  await resposta(page).fill("Uma vez só.");
  await responder(page).click();
  await page.getByRole("link", { name: "Voltar para a fila" }).click();
  await expect(titulo(page, "Fila")).toBeVisible();
  await page.goBack();
  await expect(resposta(page)).toHaveValue("Uma vez só.");
  await expect(resposta(page)).not.toBeEditable();
  await expect(responder(page)).toHaveAttribute("aria-disabled", "true");
  liberar();
  await expect(resposta(page)).toHaveValue("");
  await expect(resposta(page)).toBeEditable();
  await expect(branca(page).getByRole("listitem")).toContainText(["Uma vez só."]);
  const conversa = await page.request.get(`/chamados/${id}/comentarios`);
  expect(await conversa.json()).toHaveLength(1);
});

test("a falha de um envio aparece para quem saiu da ficha e voltou", async ({ page }) => {
  await abrirComo(page, "caio", await abrirChamado("Falhou longe"));
  const liberar = await segurarEnvio(page, 500);
  await resposta(page).fill("Não perca isto.");
  await responder(page).click();
  await page.getByRole("link", { name: "Voltar para a fila" }).click();
  await expect(titulo(page, "Fila")).toBeVisible();
  const chegou = page.waitForResponse("**/comentarios");
  liberar();
  await chegou;
  await page.goBack();
  await expect(page.getByRole("alert")).toHaveText("O servidor não conseguiu responder. Tente de novo");
  await expect(resposta(page)).toHaveValue("Não perca isto.");
  await expect(resposta(page)).toBeEditable();
});

test("pelo teclado, se o chamado acabou de fechar, o foco vai para o motivo", async ({ page }) => {
  const id = await abrirChamado("Foco no motivo", "resolvido");
  await abrirComo(page, "caio", id);
  await resposta(page).fill("tarde demais");
  await chamarComo("renata", "patch", `/chamados/${id}/status`, { status: "fechado" });
  await responder(page).press("Enter");
  await expect(page.getByText(FECHADO)).toBeFocused();
});

test("no celular, quem anota também vê que o chamado fechou ou que a tela está atrasada", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.clock.install();
  const id = await abrirChamado("Fechou no celular", "resolvido");
  await abrirComo(page, "caio", id);
  await puxarVia(page);
  await anotacao(page).fill("quase pronto");
  const avisos = alcancaveis(amarela(page), "p");
  await page.route("**/comentarios", (rota) => rota.abort());
  await page.clock.runFor(15_000);
  await expect(avisos.filter({ hasText: "Não foi possível atualizar" })).toBeVisible();
  await page.unroute("**/comentarios");
  await chamarComo("renata", "patch", `/chamados/${id}/status`, { status: "fechado" });
  await page.clock.runFor(15_000);
  await expect(avisos.filter({ hasText: FECHADO })).toBeVisible();
  await expect(avisos.filter({ hasText: "Não foi possível atualizar" })).toHaveCount(0);
  await expect(anotacao(page)).toHaveValue("quase pronto");
});

const ESPACO = { elemento: "li", propriedades: ["height", "overflow", "paddingBlock"] };

test("o espaço da própria resposta abre aos poucos, nas duas vias; o da resposta de outra pessoa, não", async ({ page }) => {
  const animadas = await anotarAnimacoes(page);
  await page.clock.install();
  const id = await abrirChamado("Espaço");
  await abrirComo(page, "caio", id);
  await resposta(page).fill("Minha resposta");
  await responder(page).click();
  await expect(branca(page).getByRole("listitem")).toHaveCount(1);
  expect(await animadas()).toEqual([ESPACO, ESPACO]);
  await chamarComo("ana", "post", `/chamados/${id}/comentarios`, { texto: "Resposta da Ana", interno: false });
  await page.clock.runFor(15_000);
  await expect(branca(page).getByRole("listitem")).toHaveCount(2);
  expect(await animadas()).toEqual([ESPACO, ESPACO]);
});

test("com movimento reduzido, a resposta aparece na hora", async ({ page }) => {
  const animadas = await anotarAnimacoes(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await abrirComo(page, "caio", await abrirChamado("Na hora"));
  await resposta(page).fill("Minha resposta");
  await responder(page).click();
  await expect(branca(page).getByRole("listitem")).toHaveCount(1);
  expect(await animadas()).toEqual([]);
});
