import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

let pasta: string;
let codigo: string;

beforeAll(async () => {
  pasta = await mkdtemp(join(tmpdir(), "compilacao-"));
  // A pasta é só deste teste, então ele não precisa esperar outra compilação do projeto.
  const vite = Bun.spawn(["bun", "--bun", "vite", "build", "--config", "web/vite.config.ts", "--outDir", pasta, "--bypass-lock"], {
    // O `bun test` usa "test", e o Svelte compilaria em modo de desenvolvimento, sem descartar o que sobra.
    env: { ...process.env, NODE_ENV: "production", VITE_DEMONSTRACAO: "false" },
    stdout: "ignore",
    stderr: "pipe",
  });
  const erros = await new Response(vite.stderr).text();
  if ((await vite.exited) !== 0) throw new Error(erros);
  const arquivos = await Array.fromAsync(new Bun.Glob("assets/*.js").scan({ cwd: pasta, absolute: true }));
  codigo = (await Promise.all(arquivos.map((arquivo) => Bun.file(arquivo).text()))).join("\n");
}, 60_000);

afterAll(() => rm(pasta, { recursive: true, force: true }));

test("VITE_DEMONSTRACAO=false não liga a capa", () => {
  expect(codigo.includes("Sem conexão")).toBe(true);
  expect(codigo.includes("Entre e mexa à vontade")).toBe(false);
});

test("sem a demonstração, não há faixa", () => {
  expect(codigo.includes("Ver como")).toBe(false);
});

test("sem a demonstração, as consultas não pausam", () => {
  expect(codigo.includes("wheel")).toBe(false);
});

test("sem a demonstração, só o cliente da API do sistema é montado", () => {
  expect(codigo.match(/\(location\.origin,/g)).toHaveLength(1);
});
