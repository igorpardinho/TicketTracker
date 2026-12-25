import { createApp } from "./app";
import { loadEnv } from "./env";

const { port } = loadEnv(process.env);

createApp().listen(port);
console.log(`TicketTracker em http://localhost:${port} (documentação em /openapi)`);
