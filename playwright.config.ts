import { defineConfig } from "@playwright/test";

// Quem grava dados usa outro servidor, com outro banco, para não mudar o que os demais testes contam.
const servidor = (porta: number, arquivo: string, banco = "") => ({
  command: `bun tests/e2e/${arquivo} ${porta} ${banco}`,
  url: `http://localhost:${porta}/health`,
  reuseExistingServer: false,
  stderr: "pipe" as const,
});

export default defineConfig({
  testDir: "tests/e2e",
  // Outra terminação que não .test/.spec, para o `bun test` não pegar estes arquivos.
  testMatch: "*.e2e.ts",
  fullyParallel: true,
  workers: 2,
  forbidOnly: !!process.env.CI,
  // O limite de tentativas de login é contado no banco: repetir um teste mudaria o resultado.
  retries: 0,
  timeout: 15_000,
  expect: { timeout: 3_000 },
  reporter: "list",
  use: { locale: "pt-BR", screenshot: "only-on-failure", actionTimeout: 3_000 },
  projects: [
    { name: "leitura", testIgnore: ["**/escrita/**", "**/demonstracao/**"], use: { baseURL: "http://localhost:3100" } },
    { name: "escrita", testDir: "tests/e2e/escrita", use: { baseURL: "http://localhost:3101" } },
    { name: "demonstracao", testDir: "tests/e2e/demonstracao", use: { baseURL: "http://localhost:3102" } },
  ],
  webServer: [
    servidor(3100, "servidor.ts", "e2e"),
    servidor(3101, "servidor.ts", "e2e_escrita"),
    servidor(3102, "servidor-demonstracao.ts"),
  ],
});
