import { join } from "node:path";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { comPrazo } from "../prazo";

const PASTA_DO_SISTEMA = join(import.meta.dir, "../../drizzle");
// Qualquer número serve, desde que só as migrations o usem.
export const TRAVA = 7_305_521;

// Aplica o que falta. `url` precisa ser a conexão direta: a trava vale por sessão, e um pooler troca de sessão.
export async function migrar(url: string, { esperaMs = 60_000, pasta = PASTA_DO_SISTEMA } = {}) {
  const client = postgres(url, { max: 1, onnotice: () => {} });
  let travou = false;
  try {
    // Duas publicações ao mesmo tempo: a segunda espera e não encontra mais nada a fazer. Fechar a conexão solta a trava.
    // O prazo cobre só a espera; a migração em si pode demorar.
    await comPrazo(
      client`select pg_advisory_lock(${TRAVA})`,
      esperaMs,
      `O banco não respondeu em ${esperaMs / 1000} s, ou outra migração não terminou`,
    );
    travou = true;
    await migrate(drizzle(client), { migrationsFolder: pasta });
  } finally {
    // Sem a trava, a consulta ainda está pendente e não há o que esperar.
    await client.end({ timeout: travou ? 5 : 0 });
  }
}
