import { expect, test } from "bun:test";
import { loadEnv, loadEnvDemonstracao } from "../src/env";

const databaseUrl = "postgres://u:p@localhost/db";

test.each([undefined, "", "   "])("rejeita DATABASE_URL %p", (value) => {
  expect(() => loadEnv({ DATABASE_URL: value })).toThrow("DATABASE_URL");
});

test("usa por padrão a porta 3000 e as opções seguras", () => {
  expect(loadEnv({ DATABASE_URL: databaseUrl })).toEqual({
    databaseUrl,
    port: 3000,
    cookieSeguro: true,
    documentacao: false,
    proxyConfiavel: false,
  });
});

test("lê PORT", () => {
  expect(loadEnv({ DATABASE_URL: databaseUrl, PORT: "8080" }).port).toBe(8080);
});

test.each(["abc", "0", "65536", "30.5"])("rejeita PORT %p", (PORT) => {
  expect(() => loadEnv({ DATABASE_URL: databaseUrl, PORT })).toThrow("PORT");
});

test("permite desligar o cookie seguro para HTTP local", () => {
  expect(loadEnv({ DATABASE_URL: databaseUrl, COOKIE_SECURE: "false" }).cookieSeguro).toBe(false);
});

test("rejeita COOKIE_SECURE inválida", () => {
  expect(() => loadEnv({ DATABASE_URL: databaseUrl, COOKIE_SECURE: "nao" })).toThrow("COOKIE_SECURE");
});

test.each([
  ["DOCUMENTACAO", "documentacao"],
  ["PROXY_CONFIAVEL", "proxyConfiavel"],
] as const)("%s liga só com true, e rejeita outros valores", (variavel, campo) => {
  expect(loadEnv({ DATABASE_URL: databaseUrl, [variavel]: "true" })[campo]).toBe(true);
  expect(loadEnv({ DATABASE_URL: databaseUrl, [variavel]: "false" })[campo]).toBe(false);
  expect(() => loadEnv({ DATABASE_URL: databaseUrl, [variavel]: "sim" })).toThrow(variavel);
});

test("a demonstração exige segredos longos e prefere a conexão direta do banco", () => {
  const env = {
    DATABASE_URL: "postgres://pooler/x",
    DATABASE_URL_UNPOOLED: "postgres://direto/x",
    DEMONSTRACAO_SEGREDO: "a".repeat(32),
    CRON_SECRET: "b".repeat(32),
  };
  expect(loadEnvDemonstracao(env)).toEqual({
    databaseUrl: "postgres://direto/x",
    segredo: "a".repeat(32),
    segredoDaLimpeza: "b".repeat(32),
  });
  expect(loadEnvDemonstracao({ ...env, DATABASE_URL_UNPOOLED: undefined }).databaseUrl).toBe("postgres://pooler/x");
  expect(() => loadEnvDemonstracao({ ...env, DATABASE_URL: "", DATABASE_URL_UNPOOLED: "" })).toThrow("DATABASE_URL");
  for (const nome of ["DEMONSTRACAO_SEGREDO", "CRON_SECRET"]) {
    expect(() => loadEnvDemonstracao({ ...env, [nome]: undefined })).toThrow(nome);
    const curto = "curto-demais";
    const falha = (() => {
      try {
        loadEnvDemonstracao({ ...env, [nome]: curto });
      } catch (error) {
        return String(error);
      }
    })();
    expect(falha).toContain(nome);
    // O valor não pode ir para o log da publicação.
    expect(falha).not.toContain(curto);
  }
});
