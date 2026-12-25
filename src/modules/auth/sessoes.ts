import type { Conexao } from "../../db";
import { NaoAutenticadoError } from "./erros";
import { apagarSessao, apagarSessoes, apagarSessoesVencidas, buscarUsuarioDaSessao, inserirSessao } from "./repositorio";

export const DURACAO_SESSAO_SEGUNDOS = 7 * 24 * 60 * 60;

const hashDoToken = (token: string) => new Bun.CryptoHasher("sha256").update(token).digest("hex");

// Não confere senha nem se a conta está ativa: quem chama já fez isso. Devolve o token, que só existe no cookie.
export async function iniciarSessao(db: Conexao, usuarioId: number) {
  await apagarSessoesVencidas(db, usuarioId);
  const token = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64url");
  const expiraEm = new Date(Date.now() + DURACAO_SESSAO_SEGUNDOS * 1000);
  await inserirSessao(db, { tokenHash: hashDoToken(token), usuarioId, expiraEm });
  return token;
}

export async function usuarioDaSessao(db: Conexao, token: string) {
  const usuario = await buscarUsuarioDaSessao(db, hashDoToken(token));
  if (!usuario) throw new NaoAutenticadoError();
  return usuario;
}

export async function sair(db: Conexao, token: string) {
  await apagarSessao(db, hashDoToken(token));
}

export async function encerrarSessoes(db: Conexao, usuarioId: number) {
  await apagarSessoes(db, usuarioId);
}

export async function encerrarOutrasSessoes(db: Conexao, usuarioId: number, token: string) {
  await apagarSessoes(db, usuarioId, { menos: hashDoToken(token) });
}
