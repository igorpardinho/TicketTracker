import { svelte } from "@sveltejs/vite-plugin-svelte";
import { defineConfig } from "vite";

const api = `http://127.0.0.1:${process.env.PORT?.trim() || 3000}`;

export default defineConfig({
  root: import.meta.dirname,
  plugins: [svelte()],
  build: { outDir: "dist", emptyOutDir: true },
  server: {
    host: "127.0.0.1",
    port: 5173,
    strictPort: true,
    // Endereço que o Codespaces dá às portas encaminhadas.
    allowedHosts: [".app.github.dev"],
    proxy: Object.fromEntries(["/auth", "/usuarios", "/chamados", "/health", "/openapi"].map((rota) => [rota, api])),
  },
});
