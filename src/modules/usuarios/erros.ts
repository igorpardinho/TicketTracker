import { ErroDeDominio } from "../erros";

export class EmailEmUsoError extends ErroDeDominio {
  constructor() {
    super("conflito", "Já existe um usuário com este e-mail");
  }
}

export class UsuarioNaoEncontradoError extends ErroDeDominio {
  constructor() {
    super("nao_encontrado", "Usuário não encontrado");
  }
}

// O admin tentou fazer consigo o que só vale para outra conta.
export class ContaPropriaError extends ErroDeDominio {
  constructor(mensagem: string) {
    super("conflito", mensagem);
  }
}
