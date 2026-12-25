import { createApp } from "../../src/app";
import type { Db } from "../../src/db";
import { usuarios } from "../../src/db/schema";
import { COOKIE_SESSAO } from "../../src/modules/auth/plugin";
import { iniciarSessao } from "../../src/modules/auth/service";
import type { NovoUsuario } from "../../src/modules/usuarios/service";

export const SENHA = "senha-de-teste-1";

// Custo mínimo, só para os testes: o Argon2 padrão é lento de propósito.
// O custo real é exercitado no cadastro, na troca de senha e no script de admin.
export const senhaHash = Bun.password.hash(SENHA, { algorithm: "argon2id", memoryCost: 8, timeCost: 1 });

export function criarCliente(db: Db, cookieSeguro = true) {
  const app = createApp({ db, cookieSeguro, proxyConfiavel: true });

  const pedir = (method: string, path: string, body?: unknown, cookie?: string, origem?: string, chave?: string) =>
    app.handle(
      new Request(`http://localhost${path}`, {
        method,
        headers: { "content-type": "application/json", ...(cookie && { cookie }), ...(origem && { "x-forwarded-for": origem }), ...(chave && { "idempotency-key": chave }) },
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
    );

  return {
    pedir,
    // Cria o usuário e devolve o cookie de uma sessão, sem passar pelo login (coberto em auth.test.ts).
    async entrarComo(perfil: NovoUsuario["perfil"], nome: string = perfil) {
      const email = `${nome}@empresa.com`;
      const [usuario] = await db
        .insert(usuarios)
        .values({ nome, email, perfil, senhaHash: await senhaHash })
        .returning({ id: usuarios.id });
      return `${COOKIE_SESSAO}=${await iniciarSessao(db, usuario!.id)}`;
    },
  };
}
