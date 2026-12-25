// Os tipos que a camada HTTP sabe responder. O status de cada um fica em `src/erros.ts`.
export type TipoDeErro = "nao_autenticado" | "sem_permissao" | "nao_encontrado" | "conflito" | "muitas_tentativas";

// `codigo`: para quem chama distinguir erros do mesmo tipo. `segundosDeEspera`: quando tentar de novo.
type Detalhes = { codigo?: string; segundosDeEspera?: number };

// Base das recusas por regra de negócio. A mensagem chega à pessoa.
export abstract class ErroDeDominio extends Error {
  constructor(
    readonly tipo: TipoDeErro,
    mensagem: string,
    readonly detalhes: Detalhes = {},
  ) {
    super(mensagem);
  }
}

export class ChaveReutilizadaError extends ErroDeDominio {
  constructor() {
    super("conflito", "Este envio já foi recebido com outro conteúdo", { codigo: "chave_reutilizada" });
  }
}
