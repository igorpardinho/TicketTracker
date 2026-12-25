import { defineConfig } from "drizzle-kit";

// Só gera as migrations do banco de controle; quem aplica é `abrirControle`.
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/demonstracao/schema.ts",
  out: "./drizzle-demonstracao",
});
