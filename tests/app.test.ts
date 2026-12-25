import { expect, test } from "bun:test";
import { createApp } from "../src/app";

const get = (path: string) => createApp().handle(new Request(`http://localhost${path}`));

test("GET /health responde ok", async () => {
  const res = await get("/health");
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ status: "ok" });
});

test("a documentação OpenAPI descreve /health", async () => {
  const res = await get("/openapi/json");
  expect(res.status).toBe(200);
  const spec = (await res.json()) as { paths: Record<string, unknown> };
  expect(spec.paths).toHaveProperty("/health");
});
