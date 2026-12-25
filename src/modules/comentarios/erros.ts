import { ErroDeDominio } from "../erros";

export class ChamadoFechadoError extends ErroDeDominio {
  constructor() {
    super("conflito", "Um chamado fechado não recebe comentários");
  }
}
