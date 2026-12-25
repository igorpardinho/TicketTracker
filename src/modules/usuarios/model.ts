import { t } from "elysia";
import { perfil } from "../../db/schema";
import { textoModel } from "../model";

const perfilModel = t.UnionEnum(perfil.enumValues);

export const senhaModel = t.String({ minLength: 8, maxLength: 128 });

export const novoUsuarioModel = t.Object({
  nome: textoModel(255),
  email: t.String({ format: "email", maxLength: 255 }),
  perfil: perfilModel,
  senha: senhaModel,
});

export const usuarioModel = t.Object({
  id: t.Integer(),
  nome: t.String(),
  email: t.String(),
  perfil: perfilModel,
  ativo: t.Boolean(),
});

export const redefinicaoDeSenhaModel = t.Object({ novaSenha: senhaModel });

export const mudancaDeAtivoModel = t.Object({ ativo: t.Boolean() });
