import { type Cookie, Elysia } from "elysia";
import type { Db } from "../db";
import { chamados, comentarios, usuarios } from "../db/schema";
import { tratamentoDeErros } from "../erros";
import { origemDaRequisicao } from "../modules/auth/origem";
import { saude } from "../saude";
import { seguranca, TAMANHO_MAXIMO } from "../seguranca";
import { webRoutes } from "../web";
import type { Bancos } from "./bancos";
import { criarConexoes } from "./conexoes";
import type { Controle } from "./controle";
import { errosDaDemonstracao, LimiteDaVisitaError, SemVisitaError } from "./erros";
import { codigoDaVisita, demonstracaoRoutes } from "./routes";
import { criarVisitas, LIMITES, type Limites } from "./visitas";

// O que é entregue ao sistema da visita. Um módulo novo entra aqui.
export const CAMINHOS_DO_SISTEMA = ["/auth", "/usuarios", "/chamados"];

type Opcoes = {
  controle: Controle;
  bancos: Bancos;
  // Cifra os endereços de rede guardados.
  segredo: string;
  segredoDaLimpeza: string;
  cookieSeguro: boolean;
  proxyConfiavel?: boolean;
  web?: string;
  limites?: Limites;
  depois?: (tarefa: Promise<unknown>) => void;
};

// Fica por fora do sistema: descobre de quem é a visita e entrega o pedido ao `createApp` ligado ao banco dela.
export function createDemonstracao({
  controle,
  bancos,
  segredo,
  segredoDaLimpeza,
  cookieSeguro,
  proxyConfiavel = false,
  web,
  limites = LIMITES,
  depois = () => {},
}: Opcoes) {
  const visitas = criarVisitas({ controle, bancos, segredo, limites });
  const conexoes = criarConexoes({ bancos, cookieSeguro, proxyConfiavel });

  async function entregar({ request, cookie }: { request: Request; cookie: Record<string, Cookie<unknown>> }) {
    const codigo = codigoDaVisita(cookie);
    const visita = await visitas.achar(codigo);
    if (!visita) {
      throw new SemVisitaError(
        codigo ? "Sua demonstração terminou. Escolha um perfil para começar outra" : "Comece por um dos perfis da demonstração",
      );
    }
    return conexoes.usar(visita.banco, async ({ db, app }) => {
      await conferirLimite(db, request, limites);
      return app.handle(request);
    });
  }

  const app = new Elysia({ serve: { maxRequestBodySize: TAMANHO_MAXIMO } })
    .use(seguranca(cookieSeguro))
    .use(errosDaDemonstracao)
    .use(tratamentoDeErros)
    .use(saude(controle))
    .use(demonstracaoRoutes({
      visitas,
      conexoes,
      origemDe: origemDaRequisicao(proxyConfiavel),
      cookieSeguro,
      segredoDaLimpeza,
      depois,
    }))
    .use(web ? webRoutes(web) : new Elysia());
  for (const caminho of CAMINHOS_DO_SISTEMA) {
    // Sem ler o corpo: quem lê é o sistema da visita.
    app.all(caminho, entregar, { parse: "none" }).all(`${caminho}/*`, entregar, { parse: "none" });
  }
  return { app, visitas, encerrar: conexoes.encerrar };
}

// Teto do que uma visita grava. Dois envios juntos podem passar um pouco dele, sem prejuízo.
async function conferirLimite(db: Db, request: Request, limites: Limites) {
  if (request.method !== "POST") return;
  const caminho = new URL(request.url).pathname.replace(/\/+$/, "");
  if (caminho === "/chamados" && (await db.$count(chamados)) >= limites.chamados) throw new LimiteDaVisitaError("chamados");
  if (caminho === "/usuarios" && (await db.$count(usuarios)) >= limites.contas) throw new LimiteDaVisitaError("contas");
  if (/^\/chamados\/[^/]+\/comentarios$/.test(caminho) && (await db.$count(comentarios)) >= limites.comentarios) {
    throw new LimiteDaVisitaError("comentários");
  }
}
