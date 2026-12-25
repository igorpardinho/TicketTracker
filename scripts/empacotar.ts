// Monta em `publicacao/` o que vai para a Vercel: só o código compilado e as telas, nunca os fontes.
// Precisa de `bun run build:demonstracao` antes e do comando `vercel` instalado. Não publica nada.
import { cp, mkdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { $ } from "bun";

const PASTA = "publicacao";
const TELAS = "web/dist-demonstracao";
const FUNCAO = join(PASTA, ".vercel/output/functions/index.func");

if (!(await Bun.file(`${TELAS}/index.html`).exists())) throw new Error("Rode `bun run build:demonstracao` antes");

await rm(PASTA, { recursive: true, force: true });
await mkdir(PASTA);
// As dependências ficam de fora do arquivo: a Vercel reconhece o servidor pelo import de `elysia`.
const { outputs } = await Bun.build({ entrypoints: ["src/vercel.ts"], target: "bun", packages: "external" });
await Bun.write(join(PASTA, "index.js"), outputs[0]!);
for (const arquivo of ["package.json", "bun.lock"]) await cp(arquivo, join(PASTA, arquivo));
await Bun.write(
  join(PASTA, "vercel.json"),
  JSON.stringify({
    framework: "elysia",
    bunVersion: "1.x",
    // Ao lado do banco, em São Paulo.
    regions: ["gru1"],
    installCommand: "bun install --production --frozen-lockfile",
    buildCommand: "true",
    crons: [{ path: "/demonstracao/limpeza", schedule: "0 6 * * *" }],
  }),
);
// `vercel build` só lê daqui a que projeto pertence; sem as variáveis, vale um ensaio.
await Bun.write(
  join(PASTA, ".vercel/project.json"),
  JSON.stringify({
    projectId: process.env.VERCEL_PROJECT_ID || "prj_ensaio",
    orgId: process.env.VERCEL_ORG_ID || "team_ensaio",
    settings: { framework: "elysia" },
  }),
);

await $`vercel build --prod --yes`.cwd(PASTA);

if (!(await Bun.file(join(FUNCAO, "index.js")).exists())) throw new Error("A Vercel não reconheceu o servidor");
const expostos = await Array.fromAsync(new Bun.Glob("**/*").scan({ cwd: join(PASTA, ".vercel/output/static"), dot: true })).catch(() => []);
if (expostos.length > 0) throw new Error(`Estes arquivos ficariam públicos: ${expostos.join(", ")}`);
await cp(TELAS, join(FUNCAO, "web"), { recursive: true });
console.log(`Pronto em ${PASTA}/`);
