import { join } from "node:path";
import { waitUntil } from "@vercel/functions";
import { createDemonstracao } from "./demonstracao/app";
import { criarBancos, PREFIXO_PUBLICADO } from "./demonstracao/bancos";
import { conectarControle } from "./demonstracao/controle";
import { loadEnvDemonstracao } from "./env";

// Ponto de entrada da demonstração na Vercel. O banco-modelo já foi montado por `scripts/preparar-publicacao.ts`.
const { databaseUrl, segredo, segredoDaLimpeza } = loadEnvDemonstracao(process.env);

export default createDemonstracao({
  controle: conectarControle(databaseUrl).db,
  bancos: criarBancos({ url: databaseUrl, prefixo: PREFIXO_PUBLICADO }),
  segredo,
  segredoDaLimpeza,
  cookieSeguro: true,
  // A Vercel sobrescreve X-Forwarded-For com o endereço real.
  proxyConfiavel: true,
  // `scripts/empacotar.ts` põe as telas ao lado do código.
  web: join(import.meta.dir, "web"),
  depois: waitUntil,
}).app;
