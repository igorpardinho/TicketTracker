import { createApp } from "../../src/app";
import type { Db } from "../../src/db";
import { usuarios } from "../../src/db/schema";
import { COOKIE_SESSAO } from "../../src/modules/auth/plugin";
import { iniciarSessao } from "../../src/modules/auth/service";
import type { NovoUsuario } from "../../src/modules/usuarios/service";

export const SENHA = "senha-de-teste-1";

// Argon2 é lento de propósito; um hash por processo mantém os testes rápidos.
const senhaHash = Bun.password.hash(SENHA);

export function criarCliente(db: Db, cookieSeguro = true) {
  const app = createApp({ db, cookieSeguro });

  const pedir = (method: string, path: string, body?: unknown, cookie?: string) =>
    app.handle(
      new Request(`http://localhost${path}`, {
        method,
        headers: { "content-type": "application/json", ...(cookie && { cookie }) },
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
