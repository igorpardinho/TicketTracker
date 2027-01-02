import { getSchemaValidator } from "elysia";
import { createDb } from "../src/db";
import { loadEnv } from "../src/env";
import { resumirErro } from "../src/log";
import { novoUsuarioModel } from "../src/modules/usuarios/model";
import { EmailEmUsoError } from "../src/modules/usuarios/erros";
import { criarUsuario } from "../src/modules/usuarios/service";
import { lerSenha } from "./ler-senha";

const PERGUNTA_SENHA = "Senha (mínimo de 8 caracteres):";

async function perguntarSenha() {
  if (process.stdin.isTTY) {
    const senha = await lerSenha(process.stdin, process.stdout, `${PERGUNTA_SENHA} `);
    if (senha !== null) return senha;
    console.error("Cancelado.");
    process.exit(130);
  }
  // Sem terminal não há eco. O `prompt` já guardou o resto da entrada, então só ele alcança a senha.
  const senha = prompt(PERGUNTA_SENHA) ?? "";
  console.log();
  return senha;
}

const { databaseUrl } = loadEnv(process.env);
const dados = {
  nome: prompt("Nome:") ?? "",
  email: prompt("E-mail:") ?? "",
  senha: await perguntarSenha(),
  perfil: "admin" as const,
};

if (!getSchemaValidator(novoUsuarioModel).Check(dados)) {
  console.error("Dados inválidos: informe nome, um e-mail válido e uma senha de 8 a 128 caracteres.");
  process.exit(1);
}

const { db, client } = createDb(databaseUrl);
try {
  const usuario = await criarUsuario(db, dados);
  console.log(`Admin criado: ${usuario.email}`);
} catch (error) {
  console.error(error instanceof EmailEmUsoError ? error.message : resumirErro(error));
  process.exitCode = 1;
} finally {
  await client.end();
}
