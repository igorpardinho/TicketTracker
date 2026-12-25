// Deixa o banco pronto para uma versão da demonstração: migrations do controle e banco-modelo.
// Uso: DATABASE_URL=<conexão direta> bun scripts/preparar-publicacao.ts <versão>
import { criarBancos, PREFIXO_PUBLICADO } from "../src/demonstracao/bancos";
import { abrirControle } from "../src/demonstracao/controle";
import { montarModelo } from "../src/demonstracao/modelo";
import { loadEnv } from "../src/env";
import { resumirErro } from "../src/log";

const versao = process.argv[2];
try {
  if (!versao) throw new Error("Informe a versão");
  const { databaseUrl } = loadEnv(process.env);
  const { db: controle } = await abrirControle(databaseUrl);
  const bancos = criarBancos({ url: databaseUrl, prefixo: PREFIXO_PUBLICADO });
  console.log(`Modelo pronto: ${await montarModelo({ controle, bancos, versao })}`);
  process.exit(0);
} catch (error) {
  console.error(resumirErro(error));
  // Encerra já: uma conexão que não responde manteria o processo vivo.
  process.exit(1);
}
