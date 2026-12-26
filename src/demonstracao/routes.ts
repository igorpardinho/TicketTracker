import { timingSafeEqual } from "node:crypto";
import { type Cookie, Elysia, NotFoundError } from "elysia";
import { eq } from "drizzle-orm";
import type { Db } from "../db";
import { usuarioPublico } from "../db/campos";
import { usuarios } from "../db/schema";
import { resumirErro } from "../log";
import type { OrigemDe } from "../modules/auth/origem";
import { COOKIE_SESSAO, gravarSessao, type Perfil } from "../modules/auth/plugin";
import { iniciarSessao, sair } from "../modules/auth/sessoes";
import { usuarioModel } from "../modules/model";
import type { Conexoes } from "./conexoes";
import { PERSONAS } from "./dados";
import { PerfilDesativadoError, SemVisitaError } from "./erros";
import { entradaModel, limpezaModel, situacaoModel } from "./model";
import { LIMPEZA_POR_VEZ, type Visita, type Visitas } from "./visitas";

const COOKIE_VISITA = "visita";
// Mais longo que a visita, para a capa saber dizer que ela terminou.
const DURACAO_DO_COOKIE_SEGUNDOS = 7 * 24 * 60 * 60;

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
  }

  // Entra em uma visita recém-criada. A limpeza vem por último, para não disputar o banco com quem espera entrar.
  async function estrear(nova: { codigo: string; visita: Visita }, perfil: Perfil, cookie: Cookies) {
    // Antes da sessão: se ela falhar, a pessoa ainda fica com a visita que ocupou a vaga.
    gravarVisita(cookie, nova.codigo);
    try {
      return await abrirSessao(nova.visita, perfil, cookie);
    } finally {
      depois(visitas.limpar({ maximo: LIMPEZA_POR_VEZ }).catch((error) => console.error(resumirErro(error))));
    }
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
      const visita = await visitas.achar(codigoDaVisita(cookie));
      if (visita) return abrirSessao(visita, body.perfil, cookie);
      return estrear(await visitas.criar(origemDe({ request, server })), body.perfil, cookie);
    }, {
      body: entradaModel,
      response: { 200: usuarioModel },
      detail: { summary: "Entra sem senha como um dos perfis, criando a visita se preciso" },
    })
    .post("/recomecar", async ({ body, cookie, request, server }) => {
      const nova = await visitas.recomecar(codigoDaVisita(cookie), origemDe({ request, server }));
      if (!nova) throw new SemVisitaError("Sua demonstração terminou. Escolha um perfil para começar outra");
      // Antes da limpeza de `estrear`, mas sem esperar por uma consulta em curso.
      depois(conexoes.fechar(nova.anterior.banco).catch((error) => console.error(resumirErro(error))));
      return estrear(nova, body.perfil, cookie);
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
  const [usuario] = await db.select(usuarioPublico).from(usuarios).where(eq(usuarios.email, email));
  if (!usuario?.ativo) throw new PerfilDesativadoError(nome);
  return usuario;
}
