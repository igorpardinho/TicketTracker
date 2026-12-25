// Espera a operação até o prazo. Ela não é cancelada: quem chama só para de esperar.
export async function comPrazo<T>(operacao: PromiseLike<T>, ms: number, mensagem: string) {
  const { promise: prazo, reject } = Promise.withResolvers<never>();
  const relogio = setTimeout(() => reject(new Error(mensagem)), ms);
  try {
    return await Promise.race([operacao, prazo]);
  } finally {
    clearTimeout(relogio);
  }
}
