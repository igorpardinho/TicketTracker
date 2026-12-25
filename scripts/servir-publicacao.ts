// Sobe neste computador a função que `scripts/empacotar.ts` montou, para ensaiar uma publicação.
import { resolve } from "node:path";

// Em variável, porque o arquivo só existe depois de empacotar.
const funcao = resolve("publicacao/.vercel/output/functions/index.func/index.js");
const { default: app } = await import(funcao);
const port = Number(process.env.PORT || 3000);
Bun.serve({ port, fetch: (request) => app.fetch(request) });
console.log(`Ensaio em http://localhost:${port}`);
