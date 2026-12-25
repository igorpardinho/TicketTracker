import postgres from "postgres";
import { criarBancos } from "../../src/demonstracao/bancos";
import { abrirControle } from "../../src/demonstracao/controle";
import { montarModelo } from "../../src/demonstracao/modelo";
import { modelos, visitas } from "../../src/demonstracao/schema";
import { loadEnv } from "../../src/env";

// Banco de controle vazio e um prefixo só do arquivo: `listar` e a limpeza não alcançam os bancos dos outros testes.
export async function abrirDemonstracaoDeTeste(nome: string) {
  const prefixo = `ticket_tracker_test_demo_${nome}_`;
  const banco = `ticket_tracker_test_controle_${nome}`;
  const url = new URL(loadEnv(process.env).databaseUrl);
  const admin = postgres(url.href, { max: 1, onnotice: () => {} });
  await admin.unsafe(`DROP DATABASE IF EXISTS ${banco} WITH (FORCE)`);
  await admin.unsafe(`CREATE DATABASE ${banco}`);
  url.pathname = `/${banco}`;

  const { db: controle, client } = await abrirControle(url.href);
  const bancos = criarBancos({ url: url.href, prefixo });
  const apagarTudo = async () => {
    for (const criado of await bancos.listar()) await bancos.apagar(criado);
  };
  await apagarTudo();

  return {
    controle,
    bancos,
    montar: (versao = "v1", agora?: Date) => montarModelo({ controle, bancos, versao, agora }),
    async limpar() {
      await controle.delete(visitas);
      await controle.delete(modelos);
      await apagarTudo();
    },
    async fechar() {
      await apagarTudo();
      await bancos.encerrar();
      await client.end();
      await admin.unsafe(`DROP DATABASE IF EXISTS ${banco} WITH (FORCE)`);
      await admin.end();
    },
  };
}
