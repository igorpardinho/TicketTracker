import type { Conexao, Db } from "../../db";
import { ChaveReutilizadaError } from "../erros";
import { ChamadoNaoEncontradoError, TransicaoInvalidaError } from "./erros";
import { mesmoChamado, type NovoChamado, origensDe, type Status, type Usuario } from "./regras";
import { buscarPorChave, buscarPorId, inserir, listar, mudarStatusSe, travar } from "./repositorio";

export const listarChamados = (db: Db, usuario: Usuario) => listar(db, usuario);

export async function buscarChamado(db: Db, usuario: Usuario, id: number) {
  const chamado = await buscarPorId(db, usuario, id);
  if (!chamado) throw new ChamadoNaoEncontradoError();
  return chamado;
}

// Para outro módulo gravar algo no chamado sem que o status mude no meio.
export async function travarChamado(tx: Conexao, usuario: Usuario, id: number) {
  const chamado = await travar(tx, usuario, id);
  if (!chamado) throw new ChamadoNaoEncontradoError();
  return chamado;
}

// Com a mesma `chave`, devolve o chamado já aberto em vez de abrir outro.
export async function abrirChamado(db: Db, usuario: Usuario, dados: NovoChamado, chave?: string) {
  const novo = { titulo: dados.titulo.trim(), descricao: dados.descricao.trim() };
  const id = await inserir(db, usuario, novo, chave);
  if (id !== undefined) return buscarChamado(db, usuario, id);

  const original = chave && (await buscarPorChave(db, usuario, chave));
  if (!original) throw new Error("O chamado não foi gravado nem encontrado pela chave");
  if (!mesmoChamado(original, novo)) throw new ChaveReutilizadaError();
  return original;
}

export async function mudarStatus(db: Db, usuario: Usuario, id: number, status: Status) {
  const mudou = await mudarStatusSe(db, usuario, id, status, origensDe(status));
  const chamado = await buscarChamado(db, usuario, id);
  if (!mudou) throw new TransicaoInvalidaError(chamado.status, status);
  return chamado;
}
