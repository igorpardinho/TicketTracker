// O prazo da visita a que pertence o que a tela sabe; cada visita tem o seu. Fica fora da faixa e da capa porque uma
// some quando a outra aparece.
let conhecida: string | null = null;

// Anota o prazo que o servidor informou e diz se a visita é outra. Sem visita nenhuma, a última continua anotada:
// a próxima será diferente dela.
export function anotarVisita(expiraEm: string | null) {
  if (expiraEm === null) return false;
  const outra = conhecida !== null && conhecida !== expiraEm;
  conhecida = expiraEm;
  return outra;
}

// Para quando a tela já esqueceu tudo, e a próxima visita não precisa limpar de novo.
export function esquecerVisita() {
  conhecida = null;
}
