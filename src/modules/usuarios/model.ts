import { t } from "elysia";
import { perfilModel, senhaModel, textoModel } from "../model";

export const novoUsuarioModel = t.Object({
  nome: textoModel(255),
  email: t.String({ format: "email", maxLength: 255 }),
  perfil: perfilModel,
  senha: senhaModel,
});

export const redefinicaoDeSenhaModel = t.Object({ novaSenha: senhaModel });

export const mudancaDeAtivoModel = t.Object({ ativo: t.Boolean() });
