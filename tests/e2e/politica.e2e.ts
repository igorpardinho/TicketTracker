import { expect, test } from "@playwright/test";
import { comSessao, puxarVia } from "./ajuda";

const ROTEIROS = [
  { nome: "caio", caminhos: ["/fila", "/ficha/1", "/senha"] },
  { nome: "ana", caminhos: ["/canhotos", "/abrir", "/ficha/1"] },
  { nome: "renata", caminhos: ["/contas"] },
];

for (const { nome, caminhos } of ROTEIROS) {
  test(`a política de segurança não bloqueia nada nas telas de ${nome}`, async ({ page }) => {
    const bloqueios: string[] = [];
    page.on("console", (mensagem) => {
      if (/content security policy/i.test(mensagem.text())) bloqueios.push(mensagem.text());
    });
    await page.goto("/entrar");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await comSessao(page, nome);
    for (const caminho of caminhos) {
      const resposta = await page.goto(caminho);
      expect(resposta!.headers()["content-security-policy"]).toContain("default-src 'self'");
      await expect(page.getByRole("heading").first()).toBeVisible();
      if (nome === "caio" && caminho === "/ficha/1") await puxarVia(page);
    }
    // A letra é servida pelo projeto e precisa ter carregado.
    expect(await page.evaluate(`document.fonts.ready.then((fontes) => [...fontes].some((f) => f.status === "loaded"))`)).toBe(true);
    expect(bloqueios).toEqual([]);
  });
}
