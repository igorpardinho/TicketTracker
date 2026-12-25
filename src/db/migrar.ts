import { join } from "node:path";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

const PASTA = join(import.meta.dir, "../../drizzle");
// Qualquer número serve, desde que só as migrations o usem.
const TRAVA = 7_305_521;

// Aplica o que falta. `url` precisa ser a conexão direta: a trava vale por sessão, e um pooler troca de sessão.
export async function migrar(url: string) {
  const client = postgres(url, { max: 1, onnotice: () => {} });
  try {
    // Duas publicações ao mesmo tempo: a segunda espera e não encontra mais nada a fazer. Fechar a conexão solta a trava.
    await client`select pg_advisory_lock(${TRAVA})`;
    await migrate(drizzle(client), { migrationsFolder: PASTA });
  } finally {
    await client.end();
  }
}
