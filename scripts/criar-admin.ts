import { getSchemaValidator } from "elysia";
import { createDb } from "../src/db";
import { loadEnv } from "../src/env";
import { resumirErro } from "../src/log";
import { novoUsuarioModel } from "../src/modules/usuarios/model";
import { EmailEmUsoError } from "../src/modules/usuarios/erros";
import { criarUsuario } from "../src/modules/usuarios/service";

// Desliga o eco do terminal para a senha não aparecer na tela.
function perguntarSenha() {
  const eco = (modo: "echo" | "-echo") => {
    if (process.stdin.isTTY) Bun.spawnSync(["stty", modo], { stdin: "inherit" });
  };
  eco("-echo");
  try {
    return prompt("Senha (mínimo de 8 caracteres):") ?? "";
  } finally {
    eco("echo");
    console.log();
  }
}

const { databaseUrl } = loadEnv(process.env);
const dados = {
  nome: prompt("Nome:") ?? "",
  email: prompt("E-mail:") ?? "",
  senha: perguntarSenha(),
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
