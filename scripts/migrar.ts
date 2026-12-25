import { migrar } from "../src/db/migrar";
import { loadEnv } from "../src/env";
import { resumirErro } from "../src/log";

const { databaseUrl } = loadEnv(process.env);
try {
  await migrar(databaseUrl);
  console.log("Migrations aplicadas.");
} catch (error) {
  console.error(resumirErro(error));
  // Encerra já: uma conexão que não responde manteria o processo vivo.
  process.exit(1);
}
