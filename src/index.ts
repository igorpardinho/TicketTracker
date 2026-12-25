import { createApp } from "./app";
import { createDb } from "./db";
import { loadEnv } from "./env";

const { databaseUrl, port, ...opcoes } = loadEnv(process.env);

// Existe depois de `bun run build`.
const web = (await Bun.file("web/dist/index.html").exists()) ? "web/dist" : undefined;

createApp({ db: createDb(databaseUrl).db, ...opcoes, web }).listen(port);
console.log(`TicketTracker em http://localhost:${port}${opcoes.documentacao ? " (documentação em /openapi)" : ""}`);
