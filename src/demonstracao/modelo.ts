import { and, eq, isNull, ne, sql } from "drizzle-orm";
import { createDb } from "../db";
import { migrar } from "../db/migrar";
import { resumirErro } from "../log";
import type { Bancos } from "./bancos";
import { type Controle, TRAVAS } from "./controle";
import { inserirDados } from "./dados";
import { modelos, visitas } from "./schema";

type Opcoes = { controle: Controle; bancos: Bancos; versao: string; agora?: Date };

// Monta o banco que cada visita copia. O anterior só sai de cena depois que o novo está pronto.
export async function montarModelo({ controle, bancos, versao, agora = new Date() }: Opcoes) {
  const banco = bancos.nome("modelo", versao);
  const anterior = await controle.transaction(async (tx) => {
    // Uma montagem por vez: duas publicações juntas apagariam o modelo uma da outra.
    await tx.execute(sql`select pg_advisory_xact_lock(${TRAVAS.modelo})`);
    const [atual] = await tx.select({ banco: modelos.banco }).from(modelos).where(eq(modelos.ativo, true));
    // Sobras de montagens interrompidas ou que não puderam ser apagadas.
    for (const sobra of await bancos.listar("modelo")) {
      if (sobra !== atual?.banco) await apagarOuRegistrar(bancos, sobra);
    }
    if (atual?.banco === banco && (await bancos.listar("modelo")).includes(banco)) return undefined;

    await construir(bancos, banco, agora);
    // Só agora, porque montar demora: quem reservou antes já está no controle e é encerrado; quem vem depois usa o novo.
    await tx.execute(sql`select pg_advisory_xact_lock(${TRAVAS.visitas})`);
    await tx.update(modelos).set({ ativo: false }).where(eq(modelos.ativo, true));
    await tx
      .insert(modelos)
      .values({ banco, criadoEm: agora, ativo: true })
      .onConflictDoUpdate({ target: modelos.banco, set: { criadoEm: agora, ativo: true } });
    // O banco delas tem a estrutura da versão anterior.
    await tx.update(visitas).set({ encerradaEm: new Date() }).where(and(ne(visitas.modelo, banco), isNull(visitas.encerradaEm)));
    return atual;
  });
  if (anterior) await apagarOuRegistrar(bancos, anterior.banco);
  return banco;
}

async function construir(bancos: Bancos, banco: string, agora: Date) {
  try {
    // O ativo cujo banco sumiu, ou uma sobra que não pôde ser apagada.
    await bancos.apagar(banco);
    await bancos.criar(banco);
    await migrar(bancos.urlDe(banco));
    const { db, client } = createDb(bancos.urlDe(banco));
    try {
      await inserirDados(db, agora);
    } finally {
      await client.end();
    }
    await bancos.fechar(banco);
  } catch (error) {
    await apagarOuRegistrar(bancos, banco);
    throw error;
  }
}

// Para quando a falha em apagar não pode esconder outro erro nem parar o resto. Devolve se apagou.
export async function apagarOuRegistrar(bancos: Bancos, banco: string) {
  try {
    await bancos.apagar(banco);
    return true;
  } catch (error) {
    console.error(`Não foi possível apagar ${banco}: ${resumirErro(error)}`);
    return false;
  }
}
