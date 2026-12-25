import { ErroDeDominio } from "../erros";
import type { Status } from "./service";

export class ChamadoNaoEncontradoError extends ErroDeDominio {
  constructor() {
    super("nao_encontrado", "Chamado não encontrado");
  }
}

export class TransicaoInvalidaError extends ErroDeDominio {
  constructor(de: Status, para: Status) {
    super("conflito", `Um chamado "${de}" não pode passar para "${para}"`);
  }
}
