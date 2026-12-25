import { ErroDeDominio } from "../erros";

export class CredenciaisInvalidasError extends ErroDeDominio {
  constructor() {
    super("nao_autenticado", "E-mail ou senha inválidos");
  }
}

export class NaoAutenticadoError extends ErroDeDominio {
  constructor() {
    super("nao_autenticado", "Faça login para continuar");
  }
}

export class ContaDesativadaError extends ErroDeDominio {
  constructor() {
    super("sem_permissao", "Esta conta está desativada. Procure um administrador");
  }
}

export class SenhaAtualIncorretaError extends ErroDeDominio {
  constructor() {
    super("sem_permissao", "Senha atual incorreta");
  }
}

export class SemPermissaoError extends ErroDeDominio {
  constructor() {
    super("sem_permissao", "Você não tem permissão para esta ação");
  }
}

export class TentativasExcedidasError extends ErroDeDominio {
  constructor(segundosDeEspera: number) {
    super("muitas_tentativas", "Muitas tentativas. Aguarde alguns minutos e tente de novo", { segundosDeEspera });
  }
}
