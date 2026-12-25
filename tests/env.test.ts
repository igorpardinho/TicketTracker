import { expect, test } from "bun:test";
import { loadEnv } from "../src/env";

const databaseUrl = "postgres://u:p@localhost/db";

test.each([undefined, "", "   "])("rejeita DATABASE_URL %p", (value) => {
  expect(() => loadEnv({ DATABASE_URL: value })).toThrow("DATABASE_URL");
});

test("usa a porta 3000 por padrão", () => {
  expect(loadEnv({ DATABASE_URL: databaseUrl })).toEqual({ databaseUrl, port: 3000 });
});

test("lê PORT", () => {
  expect(loadEnv({ DATABASE_URL: databaseUrl, PORT: "8080" }).port).toBe(8080);
});

test.each(["abc", "0", "65536", "30.5"])("rejeita PORT %p", (PORT) => {
  expect(() => loadEnv({ DATABASE_URL: databaseUrl, PORT })).toThrow("PORT");
});
