import type { Static } from "elysia";
import type { usuarioModel } from "../../../src/modules/usuarios/model";

export type Usuario = Static<typeof usuarioModel>;
export type Perfil = Usuario["perfil"];
export type Tela = "entrar" | "fila" | "canhotos" | "abrir" | "ficha" | "contas" | "senha";
export type Destino = { tela: Tela; id?: number };

const TODOS: Perfil[] = ["solicitante", "atendente", "admin"];
const EQUIPE: Perfil[] = ["atendente", "admin"];

// Telas de endereço fixo que exigem login. A ficha, que leva um número, é tratada em `resolver`.
const TELAS: { tela: Tela; caminho: string; perfis: Perfil[]; texto: string }[] = [
  { tela: "fila", caminho: "/fila", perfis: EQUIPE, texto: "Fila" },
  { tela: "canhotos", caminho: "/canhotos", perfis: ["solicitante"], texto: "Meus chamados" },
  { tela: "abrir", caminho: "/abrir", perfis: ["solicitante"], texto: "Abrir chamado" },
  { tela: "contas", caminho: "/contas", perfis: ["admin"], texto: "Contas" },
  { tela: "senha", caminho: "/senha", perfis: TODOS, texto: "Trocar senha" },
];

const MAIOR_ID = 2_147_483_647;

// Um exemplo de cada endereço do front; a API precisa servir todos.
export const CAMINHOS = ["/", "/entrar", "/ficha/1", ...TELAS.map((t) => t.caminho)];

export const telaInicial = (perfil: Perfil) => (perfil === "solicitante" ? "/canhotos" : "/fila");

export const linksDoMenu = (perfil: Perfil) =>
  TELAS.filter((t) => t.perfis.includes(perfil)).map(({ texto, caminho }) => ({ texto, caminho }));

function encontrar(caminho: string): { tela: Tela; id?: number; perfis: Perfil[] } | undefined {
  const numero = /^\/ficha\/([1-9]\d*)$/.exec(caminho)?.[1];
  if (numero) return Number(numero) <= MAIOR_ID ? { tela: "ficha", id: Number(numero), perfis: TODOS } : undefined;
  return TELAS.find((t) => t.caminho === caminho);
}

// Diz qual tela mostrar em um endereço ou para onde levar a pessoa.
export function resolver(caminho: string, usuario: Usuario | null): Destino | { ir: string } {
  const destino = encontrar(caminho);
  if (!usuario) {
    if (caminho === "/entrar") return { tela: "entrar" };
    return { ir: destino ? `/entrar?volta=${encodeURIComponent(caminho)}` : "/entrar" };
  }
  if (!destino?.perfis.includes(usuario.perfil)) return { ir: telaInicial(usuario.perfil) };
  return destino.id === undefined ? { tela: destino.tela } : { tela: destino.tela, id: destino.id };
}

export function tituloDaTela({ tela, id }: Destino) {
  if (tela === "entrar") return "Entrar";
  if (tela === "ficha") return `Chamado nº ${id}`;
  return TELAS.find((t) => t.tela === tela)!.texto;
}

// `volta` vem da URL, então só vale se for uma tela deste front que a pessoa pode abrir.
export function destinoSeguro(volta: string | null, perfil: Perfil) {
  return volta && encontrar(volta)?.perfis.includes(perfil) ? volta : telaInicial(perfil);
}
