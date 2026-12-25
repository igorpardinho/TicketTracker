import { join } from "node:path";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { migrar } from "../db/migrar";
import * as schema from "./schema";

const PASTA = join(import.meta.dir, "../../drizzle-demonstracao");

// Abre o banco que registra visitas e modelos, com as migrations em dia.
export async function abrirControle(url: string) {
  await migrar(url, { pasta: PASTA });
  return conectarControle(url);
}

export function conectarControle(url: string) {
  const client = postgres(url, { max: 5, onnotice: () => {} });
  return { client, db: drizzle(client, { schema }) };
}

export type Controle = ReturnType<typeof conectarControle>["db"];
