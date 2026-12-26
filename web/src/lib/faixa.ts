import { type Perfil, telaInicial } from "./rotas";

// O número do chamado, se o endereço for o de uma ficha.
export const fichaAberta = (caminho: string) => Number(/^\/ficha\/([1-9]\d*)$/.exec(caminho)?.[1]) || null;

// `podeVer`: se o novo perfil alcança a ficha aberta.
export const destinoDaTroca = (caminho: string, perfil: Perfil, podeVer: boolean) =>
  fichaAberta(caminho) !== null && podeVer ? caminho : telaInicial(perfil);
