import { and, asc, count, eq, gt, isNull, min, sql } from "drizzle-orm";
import postgres from "postgres";
import type { Bancos } from "./bancos";
import type { Controle } from "./controle";
import { apagarOuRegistrar } from "./modelo";
import { modelos, visitas } from "./schema";

const HORA_MS = 60 * 60 * 1000;
const DURACAO_MS = 24 * HORA_MS;
// Uma reserva por vez, para cliques simultâneos não passarem do teto.
const TRAVA = 7_305_522;

export const LIMITES = {
  visitas: 80,
  novasPorHora: 5,
  // Soma de todos os bancos. O plano gratuito do Neon dá 1 GB.
  bytes: 850 * 1024 * 1024,
  // Dentro de cada visita.
  chamados: 200,
  comentarios: 1_000,
  contas: 50,
};
export type Limites = typeof LIMITES;

export type Visita = { banco: string; expiraEm: Date };

const segundosAte = (instante: number) => Math.max(1, Math.ceil((instante - Date.now()) / 1000));

export class DemonstracaoCheiaError extends Error {
  readonly segundosDeEspera: number;
  constructor(proximaVaga: Date | null) {
    super("A demonstração está cheia agora. Tente de novo mais tarde");
    this.segundosDeEspera = segundosAte(proximaVaga?.getTime() ?? Date.now() + HORA_MS);
  }
}

export class MuitasVisitasError extends Error {
  readonly segundosDeEspera: number;
  constructor(liberaEm: number) {
    super("Muitas demonstrações abertas a partir da sua rede. Aguarde um pouco e tente de novo");
    this.segundosDeEspera = segundosAte(liberaEm);
  }
}

type Opcoes = { controle: Controle; bancos: Bancos; segredo: string; limites?: Limites };

export function criarVisitas({ controle, bancos, segredo, limites = LIMITES }: Opcoes) {
  const hashDoCodigo = (codigo: string) => new Bun.CryptoHasher("sha256").update(codigo).digest("hex");
  const cifrarOrigem = (origem: string) => new Bun.CryptoHasher("sha256", segredo).update(origem).digest("hex");
  const abertas = () => and(isNull(visitas.encerradaEm), gt(visitas.expiraEm, new Date()));

  async function ocupacao(db: Pick<Controle, "select">, bytes: number) {
    const [linha] = await db.select({ total: count(), proximaVaga: min(visitas.expiraEm) }).from(visitas).where(abertas());
    return { vaga: linha!.total < limites.visitas && bytes < limites.bytes, proximaVaga: linha!.proximaVaga };
  }

  // Ocupa a vaga antes de criar o banco. `anterior` é a visita que está sendo recomeçada e libera a dela.
  async function reservar(codigo: string, origem: string, anterior?: Visita) {
    const bytes = await bancos.tamanhoTotal();
    return controle.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(${TRAVA})`);
      const [modelo] = await tx.select().from(modelos).where(eq(modelos.ativo, true));
      if (!modelo) throw new Error("A demonstração não tem um modelo ativo");

      const recentes = await tx
        .select({ criadaEm: visitas.criadaEm })
        .from(visitas)
        .where(and(eq(visitas.origem, origem), gt(visitas.criadaEm, new Date(Date.now() - HORA_MS))))
        .orderBy(asc(visitas.criadaEm));
      const queLibera = recentes[recentes.length - limites.novasPorHora];
      if (queLibera) throw new MuitasVisitasError(queLibera.criadaEm.getTime() + HORA_MS);

      if (anterior) await tx.update(visitas).set({ encerradaEm: new Date() }).where(eq(visitas.banco, anterior.banco));
      const { vaga, proximaVaga } = await ocupacao(tx, bytes);
      if (!vaga) throw new DemonstracaoCheiaError(proximaVaga);

      const visita = {
        banco: bancos.nome("visita", Buffer.from(crypto.getRandomValues(new Uint8Array(8))).toString("hex")),
        expiraEm: new Date(Date.now() + DURACAO_MS),
      };
      await tx.insert(visitas).values({ ...visita, codigoHash: hashDoCodigo(codigo), modelo: modelo.banco, origem });
      return { visita, modelo };
    });
  }

  async function abrir(origem: string, anterior?: Visita) {
    const codigo = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64url");
    const { visita, modelo } = await reservar(codigo, cifrarOrigem(origem), anterior);
    const desta = eq(visitas.banco, visita.banco);
    try {
      await bancos.copiar(modelo.banco, visita.banco);
      await aproximarDatas(bancos.urlDe(visita.banco), modelo.criadoEm);
      await controle.update(visitas).set({ pronta: true }).where(desta);
    } catch (error) {
      await apagarOuRegistrar(bancos, visita.banco);
      await controle.delete(visitas).where(desta);
      throw error;
    }
    return { codigo, visita };
  }

  async function achar(codigo: string | undefined): Promise<Visita | undefined> {
    if (!codigo) return undefined;
    const [visita] = await controle
      .select({ banco: visitas.banco, expiraEm: visitas.expiraEm })
      .from(visitas)
      .where(and(eq(visitas.codigoHash, hashDoCodigo(codigo)), visitas.pronta, abertas()));
    return visita;
  }

  return {
    achar,
    criar: (origem: string) => abrir(origem),
    // Devolve undefined se o código não vale mais.
    async recomecar(codigo: string | undefined, origem: string) {
      const anterior = await achar(codigo);
      if (!anterior) return undefined;
      const nova = await abrir(origem, anterior);
      await apagarOuRegistrar(bancos, anterior.banco);
      return { ...nova, anterior };
    },
    situacao: async () => ocupacao(controle, await bancos.tamanhoTotal()),
  };
}

export type Visitas = ReturnType<typeof criarVisitas>;

// O modelo envelhece entre uma publicação e outra; os chamados precisam parecer desta semana.
async function aproximarDatas(url: string, modeloDe: Date) {
  const segundos = (Date.now() - modeloDe.getTime()) / 1000;
  const client = postgres(url, { max: 1, onnotice: () => {} });
  try {
    await client`update chamados set data_criacao = data_criacao + make_interval(secs => ${segundos}::float8)`;
    await client`update comentarios set data_criacao = data_criacao + make_interval(secs => ${segundos}::float8)`;
  } finally {
    await client.end();
  }
}
