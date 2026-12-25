import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

type Conexoes = { max?: number; idle_timeout?: number };

export function createDb(url: string, conexoes: Conexoes = {}) {
  const client = postgres(url, { onnotice: () => {}, ...conexoes });
  return { client, db: drizzle(client, { schema }) };
}

export type Db = ReturnType<typeof createDb>["db"];

// O banco ou uma transação dele, para funções que servem aos dois.
export type Conexao = Omit<Db, "$client">;
