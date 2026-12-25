import { and, eq, isNull, ne, sql } from "drizzle-orm";
import { createDb } from "../db";
import { migrar } from "../db/migrar";
import { resumirErro } from "../log";
import type { Bancos } from "./bancos";
import type { Controle } from "./controle";
import { inserirDados } from "./dados";
import { modelos, visitas } from "./schema";

// Diferente da trava das visitas: montar demora, e quem já tem modelo pode continuar entrando.
const TRAVA = 7_305_523;

type Opcoes = { controle: Controle; bancos: Bancos; versao: string; agora?: Date };

// Monta o banco que cada visita copia. O anterior só sai de cena depois que o novo está pronto.
export async function montarModelo({ controle, bancos, versao, agora = new Date() }: Opcoes) {
  const banco = bancos.nome("modelo", versao);
  const anteriores = await controle.transaction(async (tx) => {
    // Uma montagem por vez: duas publicações juntas apagariam o modelo uma da outra.
    await tx.execute(sql`select pg_advisory_xact_lock(${TRAVA})`);
    const [ativo] = await tx.select().from(modelos).where(and(eq(modelos.ativo, true), eq(modelos.banco, banco)));
    if (ativo && (await bancos.listar("modelo")).includes(banco)) return [];

    await construir(bancos, banco, agora);
    await tx.update(modelos).set({ ativo: false }).where(eq(modelos.ativo, true));
    await tx
      .insert(modelos)
      .values({ banco, criadoEm: agora, ativo: true })
      .onConflictDoUpdate({ target: modelos.banco, set: { criadoEm: agora, ativo: true } });
    // O banco delas tem a estrutura da versão anterior.
    await tx.update(visitas).set({ encerradaEm: new Date() }).where(and(ne(visitas.modelo, banco), isNull(visitas.encerradaEm)));
    return tx.select({ banco: modelos.banco }).from(modelos).where(eq(modelos.ativo, false));
  });
  for (const anterior of anteriores) await apagarOuRegistrar(bancos, anterior.banco);
  return banco;
}

async function construir(bancos: Bancos, banco: string, agora: Date) {
  try {
    // Sobra de uma montagem interrompida.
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
