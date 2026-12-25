import { expect, request, test, type Locator, type Page } from "@playwright/test";
import type { Situacao } from "../../web/src/lib/fila";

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

// A cor que aparece de fato em um ponto da janela, em "r,g,b".
export async function corEm(page: Page, x: number, y: number) {
  const foto = (await page.screenshot({ clip: { x, y, width: 1, height: 1 } })).toString("base64");
  return page.evaluate<string>(`(async () => {
    const imagem = new Image();
    imagem.src = "data:image/png;base64,${foto}";
    await imagem.decode();
    const pincel = document.createElement("canvas").getContext("2d");
    pincel.drawImage(imagem, 0, 0);
    return pincel.getImageData(0, 0, 1, 1).data.slice(0, 3).join();
  })()`);
}

// Chama a API como outra pessoa, sem mexer na sessão da página.
export async function chamarComo(nome: string, metodo: "post" | "patch", caminho: string, data: object) {
  const contexto = await request.newContext({ baseURL: test.info().project.use.baseURL });
  await contexto.post("/auth/login", { data: { email: `${nome}@empresa.com`, senha: SENHA } });
  const resposta = await contexto[metodo](caminho, { data });
  expect(resposta.ok()).toBe(true);
  const corpo = await resposta.json();
  await contexto.dispose();
  return corpo;
}

const ATE: Record<Situacao, Situacao[]> = {
  aberto: [],
  em_andamento: ["em_andamento"],
  resolvido: ["em_andamento", "resolvido"],
  fechado: ["em_andamento", "resolvido", "fechado"],
};

// Um chamado da Ana só para o teste. Use apenas em `escrita/`.
export async function abrirChamado(titulo: string, situacao: Situacao = "aberto"): Promise<number> {
  const { id } = await chamarComo("ana", "post", "/chamados", { titulo, descricao: "Descrição do teste" });
  for (const status of ATE[situacao]) await chamarComo("caio", "patch", `/chamados/${id}/status`, { status });
  return id;
}

// O Playwright acha por papel até o que está em `inert`, fora do teclado e do leitor de tela. Isto não.
export const alcancaveis = (folha: Locator, elemento: string) =>
  folha.locator(`${elemento}:not([inert] ${elemento})`);

export const abaDaVia = (page: Page) => page.getByRole("button", { name: /a via interna/ });

export async function puxarVia(page: Page) {
  // Perto do alto: a aba tem a altura da folha, e clicar no meio rolaria a página.
  await abaDaVia(page).click({ position: { x: 20, y: 40 } });
  await expect(abaDaVia(page)).toHaveAccessibleName("Guardar a via interna");
}
