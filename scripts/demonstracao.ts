// Sobe a demonstração neste computador, ao lado do banco de desenvolvimento e sem tocar nele.
import postgres from "postgres";
import { createDemonstracao } from "../src/demonstracao/app";
import { criarBancos } from "../src/demonstracao/bancos";
import { abrirControle } from "../src/demonstracao/controle";
import { montarModelo } from "../src/demonstracao/modelo";
import { loadEnv } from "../src/env";

const CONTROLE = "ticket_tracker_controle";

const { databaseUrl, port, cookieSeguro, proxyConfiavel } = loadEnv(process.env);
const admin = postgres(databaseUrl, { max: 1 });
const [existe] = await admin`select 1 from pg_database where datname = ${CONTROLE}`;
if (!existe) await admin.unsafe(`create database ${CONTROLE}`);
await admin.end();

const url = new URL(databaseUrl);
url.pathname = `/${CONTROLE}`;
const { db: controle } = await abrirControle(url.href);
const bancos = criarBancos({ url: url.href, prefixo: "ticket_tracker_demo_" });
// Cada execução monta um modelo novo, para uma mudança nos dados aparecer; as visitas anteriores terminam.
await montarModelo({ controle, bancos, versao: `local_${Date.now()}` });

const segredoAleatorio = () => crypto.randomUUID() + crypto.randomUUID();
// Existe depois de `bun run build:demonstracao`.
const TELAS = "web/dist-demonstracao";
const web = (await Bun.file(`${TELAS}/index.html`).exists()) ? TELAS : undefined;
const { app, visitas } = createDemonstracao({
  controle,
  bancos,
  segredo: segredoAleatorio(),
  segredoDaLimpeza: segredoAleatorio(),
  cookieSeguro,
  proxyConfiavel,
  web,
});
await visitas.limpar();
app.listen(port);
console.log(`Demonstração em http://localhost:${port}`);
