export class ChaveReutilizadaError extends Error {
  constructor() {
    super("Este envio já foi recebido com outro conteúdo");
  }
}
