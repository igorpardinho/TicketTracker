import { t } from "elysia";
import { senhaModel } from "../usuarios/model";

export const loginModel = t.Object({
  // Recusa NUL, que o Postgres não aceita em texto.
  email: t.String({ pattern: "^[^\\u0000]+$", maxLength: 255 }),
  senha: t.String({ minLength: 1, maxLength: 128 }),
});

export const trocaDeSenhaModel = t.Object({
  senhaAtual: t.String({ minLength: 1, maxLength: 128 }),
  novaSenha: senhaModel,
});
