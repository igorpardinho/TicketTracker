import type { Conexao, Db } from "../../db";
import type { usuarios } from "../../db/schema";
import { SemPermissaoError } from "../auth/erros";
import { buscarChamado, travarChamado } from "../chamados/service";
import { ChaveReutilizadaError } from "../erros";
import { ChamadoFechadoError } from "./erros";
import { buscarPorChave, inserir, listar, type NovoComentario } from "./repositorio";

type Autor = Pick<typeof usuarios.$inferSelect, "id" | "nome" | "perfil">;

export async function listarComentarios(db: Db, usuario: Autor, chamadoId: number) {
  await buscarChamado(db, usuario, chamadoId);
  return listar(db, chamadoId, { comInternos: usuario.perfil !== "solicitante" });
}

// Com a mesma `chave`, devolve o comentário já gravado em vez de gravar outro.
export async function comentar(
  db: Db,
  autor: Autor,
  chamadoId: number,
  { texto, interno = false }: { texto: string; interno?: boolean },
  chave?: string,
) {
  if (interno && autor.perfil === "solicitante") throw new SemPermissaoError();
  const novo = { chamadoId, autorId: autor.id, texto: texto.trim(), interno };

  const comentario = await db.transaction(async (tx) => {
    const chamado = await travarChamado(tx, autor, chamadoId);
    // Antes de recusar por estar fechado: o que foi gravado antes do fechamento continua valendo.
    const repetido = await buscarRepetido(tx, novo, chave);
    if (repetido) return repetido;
    if (chamado.status === "fechado") throw new ChamadoFechadoError();
    // Sem gravar, é porque um envio simultâneo com a mesma chave gravou primeiro.
    return (await inserir(tx, novo, chave)) ?? (await buscarRepetido(tx, novo, chave));
  });
  if (!comentario) throw new Error("O comentário não foi gravado nem encontrado pela chave");
  return { ...comentario, autor: { id: autor.id, nome: autor.nome } };
}

// O comentário que a pessoa já gravou com esta chave, se houver.
async function buscarRepetido(tx: Conexao, novo: NovoComentario, chave?: string) {
  const original = chave && (await buscarPorChave(tx, novo.autorId, chave));
  if (!original) return undefined;
  const { comentario, chamadoId } = original;
  if (chamadoId !== novo.chamadoId || comentario.texto !== novo.texto || comentario.interno !== novo.interno) {
    throw new ChaveReutilizadaError();
  }
  return comentario;
}
