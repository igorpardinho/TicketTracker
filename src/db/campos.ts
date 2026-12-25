import { usuarios } from "./schema";

// O que pode sair do banco sobre uma pessoa. O hash da senha fica de fora de propósito.
export const usuarioPublico = {
  id: usuarios.id,
  nome: usuarios.nome,
  email: usuarios.email,
  perfil: usuarios.perfil,
  ativo: usuarios.ativo,
};
