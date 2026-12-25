// Os limites da API.
export const LIMITES_DA_CONTA = { nome: 255, email: 255, senha: 128 };

// O que falta em uma senha nova. Espaços valem como qualquer caractere.
export function erroDaSenha(senha: string) {
  if (!senha) return "Escreva a senha";
  return senha.length < 8 ? "Use ao menos 8 caracteres" : "";
}
