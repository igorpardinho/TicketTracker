import { t } from "elysia";
import { senhaModel } from "../usuarios/model";

export const loginModel = t.Object({
  email: t.String({ minLength: 1, maxLength: 255 }),
  senha: t.String({ minLength: 1, maxLength: 128 }),
});

export const trocaDeSenhaModel = t.Object({
  senhaAtual: t.String({ minLength: 1, maxLength: 128 }),
  novaSenha: senhaModel,
});
