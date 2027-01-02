import { afterAll, beforeAll, beforeEach, expect, test } from "bun:test";
import { listarUsuarios } from "../../src/modules/usuarios/service";
import { criarCliente, SENHA } from "../helpers/api";
import { abrirBancoDeTeste } from "../helpers/banco";
import { abrirNoTerminal } from "../helpers/terminal";

let banco: Awaited<ReturnType<typeof abrirBancoDeTeste>>;

beforeAll(async () => {
  banco = await abrirBancoDeTeste("criar_admin");
});
afterAll(() => banco?.fechar());
beforeEach(() => banco.limpar());

const rodar = (...respostas: string[]) => rodarEm(banco.url, ...respostas);

async function rodarEm(url: string, ...respostas: string[]) {
  const processo = Bun.spawn(["bun", "scripts/criar-admin.ts"], {
    env: { ...process.env, DATABASE_URL: url },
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

test("sem banco, explica a falha sem mostrar a senha nem o hash dela", async () => {
  const { codigo, texto } = await rodarEm("postgres://ninguem@127.0.0.1:1/nada", "Ana", "ana@empresa.com", SENHA);
  expect(codigo).toBe(1);
  expect(texto).toContain("ECONNREFUSED");
  expect(texto).not.toContain(SENHA);
  expect(texto).not.toContain("$argon2");
});

test("em terminal, cria um admin que entra com a senha digitada", async () => {
  await using terminal = abrirNoTerminal("scripts/criar-admin.ts", { DATABASE_URL: banco.url });
  await terminal.responder("Nome:", "Ana");
  await terminal.responder("E-mail:", "ana@empresa.com");
  await terminal.responder("(mínimo", SENHA);
  await terminal.esperar("criado:");
  expect(await terminal.codigo).toBe(0);
  expect(terminal.texto()).not.toContain(SENHA);
  const res = await criarCliente(banco.db).pedir("POST", "/auth/login", { email: "ana@empresa.com", senha: SENHA });
  expect(res.status).toBe(200);
});
