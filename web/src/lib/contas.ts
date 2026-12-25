import type { Perfil } from "./rotas";

// Os limites da API.
export const LIMITES_DA_CONTA = { nome: 255, email: 255, senha: 128 };

export const PERFIS: { valor: Perfil; texto: string }[] = [
  { valor: "solicitante", texto: "Solicitante" },
  { valor: "atendente", texto: "Atendente" },
  { valor: "admin", texto: "Administrador" },
];

export type NovaConta = { nome: string; email: string; perfil: Perfil; senha: string };

// O que falta em uma senha nova. Espaços valem como qualquer caractere.
export function erroDaSenha(senha: string) {
  if (!senha) return "Escreva a senha";
  return senha.length < 8 ? "Use ao menos 8 caracteres" : "";
}

// O formato do e-mail fica com a API, que é quem decide.
export const errosDaConta = ({ nome, email, senha }: NovaConta) => ({
  nome: nome.trim() ? "" : "Escreva o nome",
  email: email.trim() ? "" : "Escreva o e-mail",
  senha: erroDaSenha(senha),
});
