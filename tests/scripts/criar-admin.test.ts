import { afterAll, beforeAll, beforeEach, expect, test } from "bun:test";
import { listarUsuarios } from "../../src/modules/usuarios/service";
import { criarCliente, SENHA } from "../helpers/api";
import { abrirBancoDeTeste } from "../helpers/banco";

let banco: Awaited<ReturnType<typeof abrirBancoDeTeste>>;

beforeAll(async () => {
  banco = await abrirBancoDeTeste("criar_admin");
});
afterAll(() => banco?.fechar());
beforeEach(() => banco.limpar());

async function rodar(...respostas: string[]) {
  const processo = Bun.spawn(["bun", "scripts/criar-admin.ts"], {
    env: { ...process.env, DATABASE_URL: banco.url },
    stdin: new Blob([respostas.map((r) => `${r}\n`).join("")]),
    stdout: "pipe",
    stderr: "pipe",
  });
  const [saida, erro, codigo] = await Promise.all([
    new Response(processo.stdout).text(),
    new Response(processo.stderr).text(),
    processo.exited,
  ]);
  return { texto: saida + erro, codigo };
}

test("cria um admin que consegue entrar", async () => {
  const { codigo, texto } = await rodar("Ana", "ana@empresa.com", SENHA);
  expect(codigo).toBe(0);
  expect(texto).not.toContain(SENHA);
  const res = await criarCliente(banco.db).pedir("POST", "/auth/login", { email: "ana@empresa.com", senha: SENHA });
  expect(await res.json()).toMatchObject({ nome: "Ana", perfil: "admin" });
});

test("recusa dados inválidos sem criar usuário", async () => {
  const { codigo, texto } = await rodar("Ana", "ana@empresa.com", "curta");
  expect(codigo).toBe(1);
  expect(texto).toContain("8");
  expect(await listarUsuarios(banco.db)).toEqual([]);
});

test("avisa quando o e-mail já existe", async () => {
  await rodar("Ana", "ana@empresa.com", SENHA);
  const { codigo, texto } = await rodar("Outra", "ana@empresa.com", SENHA);
  expect(codigo).toBe(1);
  expect(texto).toContain("Já existe um usuário com este e-mail");
});
