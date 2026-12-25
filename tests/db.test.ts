import { afterAll, beforeAll, beforeEach, expect, test } from "bun:test";
import { eq } from "drizzle-orm";
import { chamados, usuarios } from "../src/db/schema";
import { abrirBancoDeTeste } from "./helpers/banco";

let banco: Awaited<ReturnType<typeof abrirBancoDeTeste>>;

beforeAll(async () => {
  banco = await abrirBancoDeTeste("db");
});
afterAll(() => banco?.fechar());
beforeEach(() => banco.limpar());

async function criarUsuario(email = "ana@empresa.com") {
  const [usuario] = await banco.db
    .insert(usuarios)
    .values({ nome: "Ana", email, perfil: "solicitante", senhaHash: "x" })
    .returning();
  return usuario!;
}

// Devolve o código de erro do Postgres, ou undefined se a operação passou.
async function codigoDoErro(operacao: PromiseLike<unknown>) {
  try {
    await operacao;
  } catch (error) {
    return ((error as Error).cause as { code?: string } | undefined)?.code ?? String(error);
  }
}

test("chamado nasce aberto e com o instante de criação", async () => {
  const { id } = await criarUsuario();
  const [chamado] = await banco.db
    .insert(chamados)
    .values({ titulo: "Impressora", descricao: "Não liga", usuarioId: id })
    .returning();
  expect(chamado!.status).toBe("aberto");
  expect(chamado!.dataCriacao).toBeInstanceOf(Date);
  expect(Math.abs(Date.now() - chamado!.dataCriacao.getTime())).toBeLessThan(60_000);
});

test("rejeita e-mail repetido, ignorando maiúsculas", async () => {
  await criarUsuario("ana@empresa.com");
  expect(await codigoDoErro(criarUsuario("Ana@Empresa.com"))).toBe("23505");
});

test("rejeita chamado de usuário inexistente", async () => {
  const insert = banco.db.insert(chamados).values({ titulo: "x", descricao: "x", usuarioId: 999_999 });
  expect(await codigoDoErro(insert)).toBe("23503");
});

test("rejeita status fora da lista", async () => {
  const { id } = await criarUsuario();
  const insert = banco.db
    .insert(chamados)
    .values({ titulo: "x", descricao: "x", usuarioId: id, status: "invalido" as "aberto" });
  expect(await codigoDoErro(insert)).toBe("22P02");
});

test("não exclui usuário com chamados", async () => {
  const { id } = await criarUsuario();
  await banco.db.insert(chamados).values({ titulo: "x", descricao: "x", usuarioId: id });
  expect(await codigoDoErro(banco.db.delete(usuarios).where(eq(usuarios.id, id)))).toMatch(/^(23001|23503)$/);
  expect(await banco.db.select().from(chamados)).toHaveLength(1);
});
