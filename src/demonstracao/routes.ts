import { timingSafeEqual } from "node:crypto";
import { type Cookie, Elysia, NotFoundError } from "elysia";
import { eq } from "drizzle-orm";
import type { Db } from "../db";
import { usuarios } from "../db/schema";
import { resumirErro } from "../log";
import type { OrigemDe } from "../modules/auth/origem";
import { COOKIE_SESSAO, gravarSessao, type Perfil } from "../modules/auth/plugin";
import { iniciarSessao, sair } from "../modules/auth/service";
import { usuarioModel } from "../modules/usuarios/model";
import { camposPublicos } from "../modules/usuarios/service";
import type { Conexoes } from "./conexoes";
import { PERSONAS } from "./dados";
import { PerfilDesativadoError, SemVisitaError } from "./erros";
import { entradaModel, limpezaModel, situacaoModel } from "./model";
import type { Visita, Visitas } from "./visitas";

const COOKIE_VISITA = "visita";
// Mais longo que a visita, para a capa saber dizer que ela terminou.
const DURACAO_DO_COOKIE_SEGUNDOS = 7 * 24 * 60 * 60;
const LIMPEZA_POR_VISITA = 5;

type Cookies = Record<string, Cookie<unknown>>;

const valorDe = (cookie: Cookies, nome: string) => {
  const valor = cookie[nome]?.value;
  return typeof valor === "string" && valor ? valor : undefined;
};

export const codigoDaVisita = (cookie: Cookies) => valorDe(cookie, COOKIE_VISITA);

// Compara os hashes, que têm sempre o mesmo tamanho, sem revelar pelo tempo quanto acertou.
function mesmoSegredo(recebido: string, esperado: string) {
  const hash = (texto: string) => new Bun.CryptoHasher("sha256").update(texto).digest();
  return timingSafeEqual(hash(recebido), hash(esperado));
}

type Opcoes = {
  visitas: Visitas;
  conexoes: Conexoes;
  origemDe: OrigemDe;
  cookieSeguro: boolean;
  segredoDaLimpeza: string;
  // Recebe o que pode terminar depois da resposta.
  depois: (tarefa: Promise<unknown>) => void;
};

export function demonstracaoRoutes({ visitas, conexoes, origemDe, cookieSeguro, segredoDaLimpeza, depois }: Opcoes) {
  function gravarVisita(cookie: Cookies, codigo: string) {
    cookie[COOKIE_VISITA]!.set({
      value: codigo,
      httpOnly: true,
      secure: cookieSeguro,
      sameSite: "lax",
      path: "/",
      maxAge: DURACAO_DO_COOKIE_SEGUNDOS,
    });
    depois(visitas.limpar({ maximo: LIMPEZA_POR_VISITA }).catch((error) => console.error(resumirErro(error))));
  }

  // Entra sem senha em uma das três contas do modelo, e em nenhuma outra.
  const abrirSessao = (visita: Visita, perfil: Perfil, cookie: Cookies) =>
    conexoes.usar(visita.banco, async ({ db }) => {
      const usuario = await persona(db, perfil);
      const anterior = valorDe(cookie, COOKIE_SESSAO);
      if (anterior) await sair(db, anterior);
      gravarSessao(cookie, await iniciarSessao(db, usuario.id), cookieSeguro);
      return usuario;
    });

  return new Elysia({ prefix: "/demonstracao" })
    .get("/", async ({ cookie }) => {
      const codigo = codigoDaVisita(cookie);
      const [visita, { vaga, proximaVaga }] = await Promise.all([visitas.achar(codigo), visitas.situacao()]);
      return {
        expiraEm: visita?.expiraEm.toISOString() ?? null,
        terminou: codigo !== undefined && !visita,
        vaga,
        proximaVaga: vaga ? null : (proximaVaga?.toISOString() ?? null),
      };
    }, {
      response: { 200: situacaoModel },
      detail: { summary: "Diz se há uma visita valendo e se há vaga para outra" },
    })
    .post("/entrar", async ({ body, cookie, request, server }) => {
      let visita = await visitas.achar(codigoDaVisita(cookie));
      if (!visita) {
        const nova = await visitas.criar(origemDe({ request, server }));
        gravarVisita(cookie, nova.codigo);
        visita = nova.visita;
      }
      return abrirSessao(visita, body.perfil, cookie);
    }, {
      body: entradaModel,
      response: { 200: usuarioModel },
      detail: { summary: "Entra sem senha como um dos perfis, criando a visita se preciso" },
    })
    .post("/recomecar", async ({ body, cookie, request, server }) => {
      const nova = await visitas.recomecar(codigoDaVisita(cookie), origemDe({ request, server }));
      if (!nova) throw new SemVisitaError("Sua demonstração terminou. Escolha um perfil para começar outra");
      await conexoes.fechar(nova.anterior.banco);
      gravarVisita(cookie, nova.codigo);
      return abrirSessao(nova.visita, body.perfil, cookie);
    }, {
      body: entradaModel,
      response: { 200: usuarioModel },
      detail: { summary: "Troca a visita por outra, do zero" },
    })
    .get("/limpeza", async ({ headers }) => {
      if (!mesmoSegredo(headers.authorization ?? "", `Bearer ${segredoDaLimpeza}`)) throw new NotFoundError();
      return visitas.limpar();
    }, {
      response: { 200: limpezaModel },
      detail: { hide: true },
    });
}

async function persona(db: Db, perfil: Perfil) {
  const { nome, email } = PERSONAS[perfil];
  const [usuario] = await db.select(camposPublicos).from(usuarios).where(eq(usuarios.email, email));
  if (!usuario?.ativo) throw new PerfilDesativadoError(nome);
  return usuario;
}
