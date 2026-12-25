import { createApp } from "../../src/app";
import type { Db } from "../../src/db";
import { criarUsuario, type NovoUsuario } from "../../src/modules/usuarios/service";

export const SENHA = "senha-de-teste-1";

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
    // Cria o usuário e devolve o cookie de uma sessão iniciada.
    async entrarComo(perfil: NovoUsuario["perfil"]) {
      const email = `${perfil}@empresa.com`;
      await criarUsuario(db, { nome: perfil, email, perfil, senha: SENHA });
      const res = await pedir("POST", "/auth/login", { email, senha: SENHA });
      return res.headers.get("set-cookie")!.split(";")[0]!;
    },
  };
}
