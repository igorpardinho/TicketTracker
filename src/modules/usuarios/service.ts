import type { Conexao, Db } from "../../db";
import { duplicado } from "../../db/erros";
import type { usuarios } from "../../db/schema";
import { NaoAutenticadoError } from "../auth/erros";
import { encerrarSessoes } from "../auth/sessoes";
import { liberarConta } from "../auth/tentativas";
import { ContaPropriaError, EmailEmUsoError, UsuarioNaoEncontradoError } from "./erros";
import { alterar, inserir, listar, travar } from "./repositorio";

type Dados = Pick<typeof usuarios.$inferInsert, "nome" | "email" | "perfil">;
export type NovoUsuario = Dados & { senha: string };

export const listarUsuarios = (db: Db) => listar(db);

// Sem conferir quem pede: é o que o terminal usa para criar o primeiro admin. A API usa `cadastrarUsuario`.
export const criarUsuario = async (db: Db, { senha, ...dados }: NovoUsuario) =>
  gravarUsuario(db, dados, await Bun.password.hash(senha));

export async function cadastrarUsuario(db: Db, adminId: number, { senha, ...dados }: NovoUsuario) {
  const senhaHash = await Bun.password.hash(senha);
  return db.transaction(async (tx) => {
    await exigirAdminAtivo(tx, adminId);
    return gravarUsuario(tx, dados, senhaHash);
  });
}

// Encerra todas as sessões da pessoa e libera a conta se estiver bloqueada.
export async function redefinirSenha(db: Db, adminId: number, id: number, novaSenha: string) {
  if (id === adminId) throw new ContaPropriaError("Para trocar a própria senha, informe a senha atual em /auth/senha");

  const senhaHash = await Bun.password.hash(novaSenha);
  await db.transaction(async (tx) => {
    await exigirAdminAtivo(tx, adminId, id);
    const usuario = await alterar(tx, id, { senhaHash });
    if (!usuario) throw new UsuarioNaoEncontradoError();
    await encerrarSessoes(tx, id);
    await liberarConta(tx, usuario.email);
  });
}

export async function definirAtivo(db: Db, adminId: number, id: number, ativo: boolean) {
  if (id === adminId) throw new ContaPropriaError("Você não pode ativar ou desativar a própria conta");

  return db.transaction(async (tx) => {
    // Sem isto, dois admins se desativando ao mesmo tempo deixariam o sistema sem nenhum.
    await exigirAdminAtivo(tx, adminId, id);
    const usuario = await alterar(tx, id, { ativo });
    if (!usuario) throw new UsuarioNaoEncontradoError();
    if (!ativo) await encerrarSessoes(tx, id);
    return usuario;
  });
}

// Confere de novo, na hora de gravar, se quem pede ainda é um admin ativo: outro pode tê-lo desativado durante o pedido.
// Trava também a conta que vai mudar, para as duas serem travadas juntas.
async function exigirAdminAtivo(tx: Conexao, adminId: number, alvoId = adminId) {
  const contas = await travar(tx, [adminId, alvoId]);
  if (!contas.some((conta) => conta.id === adminId && conta.ativo)) throw new NaoAutenticadoError();
}

async function gravarUsuario(db: Conexao, { nome, email, perfil }: Dados, senhaHash: string) {
  try {
    return await inserir(db, { nome: nome.trim(), email, perfil, senhaHash });
  } catch (error) {
    if (duplicado(error)) throw new EmailEmUsoError();
    throw error;
  }
}
