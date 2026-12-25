import type { Static } from "elysia";
import type { usuarioModel } from "../../../src/modules/usuarios/model";
import { numero } from "./formato";

export type Usuario = Static<typeof usuarioModel>;
export type Perfil = Usuario["perfil"];
export type Tela = "entrar" | "fila" | "canhotos" | "abrir" | "ficha" | "contas" | "senha";
export type Destino = { tela: Exclude<Tela, "ficha">; id?: undefined } | { tela: "ficha"; id: number };

const TODOS: Perfil[] = ["solicitante", "atendente", "admin"];
const EQUIPE: Perfil[] = ["atendente", "admin"];

// Telas de endereço fixo que exigem login. A ficha, que leva um número, é tratada em `resolver`.
const TELAS: { tela: Exclude<Tela, "ficha">; caminho: string; perfis: Perfil[]; texto: string }[] = [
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

const semParametros = (endereco: string) => endereco.split("?")[0]!;

function encontrar(endereco: string): { destino: Destino; perfis: Perfil[] } | undefined {
  const caminho = semParametros(endereco);
  const digitos = /^\/ficha\/([1-9]\d*)$/.exec(caminho)?.[1];
  if (digitos) return Number(digitos) <= MAIOR_ID ? { destino: { tela: "ficha", id: Number(digitos) }, perfis: TODOS } : undefined;
  const fixa = TELAS.find((t) => t.caminho === caminho);
  return fixa && { destino: { tela: fixa.tela }, perfis: fixa.perfis };
}

// Diz qual tela mostrar em um endereço ou para onde levar a pessoa.
export function resolver(endereco: string, usuario: Usuario | null): Destino | { ir: string } {
  const achado = encontrar(endereco);
  if (!usuario) {
    if (semParametros(endereco) === "/entrar") return { tela: "entrar" };
    return { ir: achado ? `/entrar?volta=${encodeURIComponent(endereco)}` : "/entrar" };
  }
  if (!achado?.perfis.includes(usuario.perfil)) return { ir: telaInicial(usuario.perfil) };
  return achado.destino;
}

export function tituloDaTela({ tela, id }: Destino) {
  if (tela === "entrar") return "Entrar";
  if (tela === "ficha") return `Ordem de serviço nº ${numero(id)}`;
  return TELAS.find((t) => t.tela === tela)!.texto;
}

// `volta` vem da URL, então só vale se for uma tela deste front que a pessoa pode abrir.
export function destinoSeguro(volta: string | null, perfil: Perfil) {
  return volta && encontrar(volta)?.perfis.includes(perfil) ? volta : telaInicial(perfil);
}
