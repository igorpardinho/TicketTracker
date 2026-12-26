import { and, asc, count, eq, gt, isNull, lte, min, notInArray, or, sql, TransactionRollbackError } from "drizzle-orm";
import postgres from "postgres";
import { BANCO_INEXISTENTE, type Bancos, codigoDoErro } from "./bancos";
import { type Controle, TRAVAS } from "./controle";
import { apagarOuRegistrar } from "./modelo";
import { modelos, visitas } from "./schema";

const HORA_MS = 60 * 60 * 1000;
const DURACAO_MS = 24 * HORA_MS;
// Uma reserva que passou disso parou no meio: copiar o modelo leva menos de um segundo.
const ABANDONO_MS = 5 * 60 * 1000;
const MEDIDA_VALE_MS = 15_000;
export const LIMPEZA_POR_VEZ = 5;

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
  // A reserva que parou no meio não conta: sem isso, ocuparia a vaga até a próxima limpeza.
  const abertas = () =>
    and(
      isNull(visitas.encerradaEm),
      gt(visitas.expiraEm, new Date()),
      or(visitas.pronta, gt(visitas.criadaEm, new Date(Date.now() - ABANDONO_MS))),
    );

  // Medir todos os bancos é caro, e a situação é pública: uma medida serve a todos por alguns segundos.
  let medida: { bytes: Promise<number>; ate: number } | undefined;
  function tamanho() {
    if (!medida || medida.ate < Date.now()) {
      const nova = { bytes: bancos.tamanhoTotal(), ate: Date.now() + MEDIDA_VALE_MS };
      nova.bytes.catch(() => {
        if (medida === nova) medida = undefined;
      });
      medida = nova;
    }
    return medida.bytes;
  }

  async function ocupacao(db: Pick<Controle, "select">) {
    const [linha] = await db.select({ total: count(), proximaVaga: min(visitas.expiraEm) }).from(visitas).where(abertas());
    return { vaga: linha!.total < limites.visitas, proximaVaga: linha!.proximaVaga };
  }

  async function situacao() {
    const [{ vaga, proximaVaga }, bytes] = await Promise.all([ocupacao(controle), tamanho()]);
    return { vaga: vaga && bytes < limites.bytes, proximaVaga };
  }

  // Sem vaga, a limpeza não pode esperar a próxima visita, que não vai chegar.
  async function situacaoDepoisDeLimpar() {
    const atual = await situacao();
    if (atual.vaga || (await limpar({ maximo: LIMPEZA_POR_VEZ })).apagadas === 0) return atual;
    return situacao();
  }

  async function conferirLimitePorHora(db: Pick<Controle, "select">, origem: string) {
    const recentes = await db
      .select({ criadaEm: visitas.criadaEm })
      .from(visitas)
      .where(and(eq(visitas.origem, origem), gt(visitas.criadaEm, new Date(Date.now() - HORA_MS))))
      .orderBy(asc(visitas.criadaEm));
    const queLibera = recentes[recentes.length - limites.novasPorHora];
    if (queLibera) throw new MuitasVisitasError(queLibera.criadaEm.getTime() + HORA_MS);
  }

  // Ocupa a vaga antes de criar o banco. A visita que está sendo recomeçada (`anterior`) já tem a dela.
  function reservar(codigo: string, origem: string, anterior?: Visita) {
    return controle.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(${TRAVAS.visitas})`);
      const [modelo] = await tx.select().from(modelos).where(eq(modelos.ativo, true));
      if (!modelo) throw new Error("A demonstração não tem um modelo ativo");
      await conferirLimitePorHora(tx, origem);
      if (!anterior) {
        const { vaga, proximaVaga } = await ocupacao(tx);
        if (!vaga) throw new DemonstracaoCheiaError(proximaVaga);
      }

      const visita = {
        banco: bancos.nome("visita", Buffer.from(crypto.getRandomValues(new Uint8Array(8))).toString("hex")),
        expiraEm: new Date(Date.now() + DURACAO_MS),
      };
      await tx.insert(visitas).values({ ...visita, codigoHash: hashDoCodigo(codigo), modelo: modelo.banco, origem });
      return { visita, modelo };
    });
  }

  // Passa a valer, no lugar da anterior. Falso se, no meio da criação, uma delas foi encerrada por outro pedido ou versão.
  const ativar = (banco: string, anterior?: Visita) =>
    controle.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(${TRAVAS.visitas})`);
      const aberta = (outro: string) => and(eq(visitas.banco, outro), isNull(visitas.encerradaEm));
      if (anterior) {
        const [trocada] = await tx
          .update(visitas)
          .set({ encerradaEm: new Date() })
          .where(aberta(anterior.banco))
          .returning({ banco: visitas.banco });
        if (!trocada) return false;
      }
      const [ativa] = await tx.update(visitas).set({ pronta: true }).where(aberta(banco)).returning({ banco: visitas.banco });
      if (!ativa) tx.rollback();
      return true;
    }).catch((error) => {
      if (error instanceof TransactionRollbackError) return false;
      throw error;
    });

  // Devolve undefined se uma versão nova ou outro pedido atropelou esta criação.
  async function abrir(origem: string, anterior?: Visita) {
    const codigo = Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString("base64url");
    const { visita, modelo } = await reservar(codigo, origem, anterior);
    const desfazer = async () => {
      await apagarOuRegistrar(bancos, visita.banco);
      await controle.delete(visitas).where(eq(visitas.banco, visita.banco));
    };
    try {
      await bancos.copiar(modelo.banco, visita.banco);
      await aproximarDatas(bancos.urlDe(visita.banco), modelo.criadoEm);
      if (await ativar(visita.banco, anterior)) return { codigo, visita };
    } catch (error) {
      await desfazer();
      if (codigoDoErro(error) === BANCO_INEXISTENTE) return undefined;
      throw error;
    }
    await desfazer();
    return undefined;
  }

  async function criar(endereco: string) {
    const origem = cifrarOrigem(endereco);
    await conferirLimitePorHora(controle, origem);
    const { vaga, proximaVaga } = await situacaoDepoisDeLimpar();
    if (!vaga) throw new DemonstracaoCheiaError(proximaVaga);
    // A segunda tentativa já encontra o modelo novo.
    const nova = (await abrir(origem)) ?? (await abrir(origem));
    if (!nova) throw new Error("O modelo mudou duas vezes durante a criação da visita");
    return nova;
  }

  async function achar(codigo: string | undefined): Promise<Visita | undefined> {
    if (!codigo) return undefined;
    const [visita] = await controle
      .select({ banco: visitas.banco, expiraEm: visitas.expiraEm })
      .from(visitas)
      .where(and(eq(visitas.codigoHash, hashDoCodigo(codigo)), visitas.pronta, abertas()));
    return visita;
  }

  // Apaga os bancos que não servem mais: vencidos, encerrados, de reservas abandonadas ou sem registro.
  async function limpar({ maximo = Number.POSITIVE_INFINITY } = {}) {
    // A lista de bancos vem antes: um banco só é criado depois do registro, então quem está nela e não tem registro sobrou.
    const existentes = await bancos.listar("visita");
    await controle
      .update(visitas)
      .set({ encerradaEm: new Date() })
      .where(and(eq(visitas.pronta, false), isNull(visitas.encerradaEm), lte(visitas.criadaEm, new Date(Date.now() - ABANDONO_MS))));
    const emUso = new Set((await controle.select({ banco: visitas.banco }).from(visitas).where(abertas())).map((v) => v.banco));

    const restantes = new Set(existentes);
    let apagadas = 0;
    for (const banco of existentes) {
      if (apagadas >= maximo) break;
      if (emUso.has(banco) || !(await apagarOuRegistrar(bancos, banco))) continue;
      restantes.delete(banco);
      apagadas++;
    }
    // Com o banco fora e o prazo vencido, o registro não serve mais, nem para o limite por hora.
    await controle.delete(visitas).where(and(lte(visitas.expiraEm, new Date()), notInArray(visitas.banco, [...restantes])));
    if (apagadas > 0) medida = undefined;
    return { apagadas };
  }

  return {
    achar,
    criar,
    limpar,
    // Devolve undefined se o código não vale mais.
    async recomecar(codigo: string | undefined, endereco: string) {
      const anterior = await achar(codigo);
      if (!anterior) return undefined;
      const nova = await abrir(cifrarOrigem(endereco), anterior);
      if (!nova) return undefined;
      // O banco da anterior fica para a limpeza: apagá-lo demora mais do que criar o novo.
      return { ...nova, anterior };
    },
    situacao: situacaoDepoisDeLimpar,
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
