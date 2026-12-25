import { t } from "elysia";
import { perfil } from "../../db/schema";

const perfilModel = t.UnionEnum(perfil.enumValues);

export const senhaModel = t.String({ minLength: 8, maxLength: 128 });

export const novoUsuarioModel = t.Object({
  nome: t.String({ pattern: "\\S", maxLength: 255 }),
  email: t.String({ format: "email", maxLength: 255 }),
  perfil: perfilModel,
  senha: senhaModel,
});

export const usuarioModel = t.Object({
  id: t.Integer(),
  nome: t.String(),
  email: t.String(),
  perfil: perfilModel,
});
