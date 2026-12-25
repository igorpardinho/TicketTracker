import { createApp } from "./app";
import { createDb } from "./db";
import { loadEnv } from "./env";

const { databaseUrl, port, cookieSeguro } = loadEnv(process.env);

createApp({ db: createDb(databaseUrl).db, cookieSeguro }).listen(port);
console.log(`TicketTracker em http://localhost:${port} (documentação em /openapi)`);
