import { expect, test } from "bun:test";
import { posix } from "node:path";

// Lê os imports de `src/` e protege as regras do CLAUDE.md sobre quem pode depender de quem.
// Só vê imports: uma consulta por `db.query`, que não importa nada, passaria e fica para a revisão.
type Import = { arquivo: string; destino: string; soTipo: boolean };

const RAIZ = `${import.meta.dir}/..`;
const IMPORT = /\b(?:import|export)\s+(type\s+)?(?:[^"';]*?\sfrom\s+)?["']([^"']+)["']|\bimport\(\s*["']([^"']+)["']/g;

const imports: Import[] = [];
for (const arquivo of new Bun.Glob("src/**/*.ts").scanSync(RAIZ)) {
  const codigo = await Bun.file(`${RAIZ}/${arquivo}`).text();
  for (const [, tipo, estatico, dinamico] of codigo.matchAll(IMPORT)) {
    const caminho = (estatico ?? dinamico)!;
    const destino = caminho.startsWith(".") ? posix.join(posix.dirname(arquivo), caminho) : caminho;
    imports.push({ arquivo, destino, soTipo: tipo !== undefined });
  }
}

const moduloDe = (caminho: string) => /^src\/modules\/([^/]+)\//.exec(caminho)?.[1];
const nomeDe = (caminho: string) => posix.basename(caminho, ".ts");
const usaDrizzle = ({ destino }: Import) => /^(drizzle-orm|postgres)(\/|$)/.test(destino);
const usaElysia = ({ destino }: Import) => /^@?elysia/.test(destino);

const proibidos = (regra: (item: Import) => boolean) =>
  imports.filter(regra).map(({ arquivo, destino }) => `${arquivo} importa ${destino}`);

test("a leitura encontra os imports", () => {
  expect(imports).toContainEqual({ arquivo: "src/app.ts", destino: "src/modules/chamados/routes", soTipo: false });
  expect(imports).toContainEqual({ arquivo: "src/app.ts", destino: "src/db", soTipo: true });
});

test("só o banco, os repositories e a demonstração usam Drizzle", () => {
  const permitido = (arquivo: string) =>
    arquivo.startsWith("src/db/") || arquivo.startsWith("src/demonstracao/") || nomeDe(arquivo) === "repositorio";
  expect(proibidos((item) => usaDrizzle(item) && !permitido(item.arquivo))).toEqual([]);
});

test("nos módulos, as tabelas só são usadas no repositório; os schemas e o plugin usam os enums", () => {
  const permitidos = ["repositorio", "model", "plugin"];
  const usaTabelas = ({ arquivo, destino, soTipo }: Import) =>
    arquivo.startsWith("src/modules/") && destino === "src/db/schema" && !soTipo && !permitidos.includes(nomeDe(arquivo));
  expect(proibidos(usaTabelas)).toEqual([]);
});

// Módulo novo entra aqui, com os que ele pode usar.
const PODE_USAR: Record<string, string[]> = {
  auth: [],
  usuarios: ["auth"],
  chamados: ["auth"],
  comentarios: ["auth", "chamados"],
};

test("os módulos dependem em um só sentido", () => {
  const foraDoSentido = ({ arquivo, destino }: Import) => {
    const [de, para] = [moduloDe(arquivo), moduloDe(destino)];
    return de !== undefined && para !== undefined && de !== para && !PODE_USAR[de]?.includes(para);
  };
  expect(proibidos(foraDoSentido)).toEqual([]);
});

test("o banco e o que é comum aos módulos não dependem de nenhum deles", () => {
  const comum = (arquivo: string) => arquivo.startsWith("src/db/") || posix.dirname(arquivo) === "src/modules";
  expect(proibidos(({ arquivo, destino }) => comum(arquivo) && moduloDe(destino) !== undefined)).toEqual([]);
});

test("ninguém alcança o repositório de um módulo por fora, nem as rotas dele a partir de outro módulo", () => {
  const porFora = ({ arquivo, destino }: Import) => {
    const dono = moduloDe(destino);
    if (dono === undefined || dono === moduloDe(arquivo)) return false;
    return nomeDe(destino) === "repositorio" || (nomeDe(destino) === "routes" && moduloDe(arquivo) !== undefined);
  };
  expect(proibidos(porFora)).toEqual([]);
});

test("rotas chegam ao banco só pelo service", () => {
  expect(proibidos(({ arquivo, destino }) => nomeDe(arquivo) === "routes" && nomeDe(destino) === "repositorio")).toEqual([]);
});

test("nos módulos, só rotas, schemas e plugin conhecem o Elysia", () => {
  const http = ["routes", "model", "plugin"];
  expect(proibidos((item) => usaElysia(item) && item.arquivo.startsWith("src/modules/") && !http.includes(nomeDe(item.arquivo)))).toEqual([]);
});

test("regras são puras: de fora, só importam tipos", () => {
  expect(proibidos(({ arquivo, soTipo }) => nomeDe(arquivo) === "regras" && !soTipo)).toEqual([]);
});
