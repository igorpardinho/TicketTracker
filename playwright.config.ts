import { defineConfig } from "@playwright/test";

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
  use: { baseURL: "http://localhost:3100", locale: "pt-BR", screenshot: "only-on-failure", actionTimeout: 3_000 },
  webServer: {
    command: "bun tests/e2e/servidor.ts",
    url: "http://localhost:3100/health",
    reuseExistingServer: false,
    stderr: "pipe",
  },
});
