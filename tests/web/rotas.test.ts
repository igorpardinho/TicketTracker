import { expect, test } from "bun:test";
import { destinoSeguro, linksDoMenu, resolver, telaInicial, tituloDaTela, type Perfil, type Usuario } from "../../web/src/lib/rotas";

const com = (perfil: Perfil): Usuario => ({ id: 1, nome: "Ana", email: "ana@empresa.com", perfil, ativo: true });

test.each([
  ["atendente", "/fila"],
  ["admin", "/fila"],
  ["solicitante", "/canhotos"],
] as const)("a tela inicial de %s é %s", (perfil, caminho) => {
  expect(telaInicial(perfil)).toBe(caminho);
  expect(resolver("/", com(perfil))).toEqual({ ir: caminho });
  expect(resolver("/entrar", com(perfil))).toEqual({ ir: caminho });
});

test.each([
  ["solicitante", ["canhotos", "abrir", "senha"]],
  ["atendente", ["fila", "senha"]],
  ["admin", ["fila", "contas", "senha"]],
] as const)("%s abre as telas do seu perfil", (perfil, telas) => {
  for (const tela of telas) expect(resolver(`/${tela}`, com(perfil))).toEqual({ tela });
});

test("sem sessão, leva ao login e guarda o destino", () => {
  expect(resolver("/entrar", null)).toEqual({ tela: "entrar" });
  expect(resolver("/ficha/48", null)).toEqual({ ir: "/entrar?volta=%2Fficha%2F48" });
  expect(resolver("/fila?situacao=fechado&busca=a", null)).toEqual({
    ir: "/entrar?volta=%2Ffila%3Fsituacao%3Dfechado%26busca%3Da",
  });
  expect(resolver("/entrar?volta=%2Ffila", null)).toEqual({ tela: "entrar" });
  expect(resolver("/", null)).toEqual({ ir: "/entrar" });
  expect(resolver("/nao-existe", null)).toEqual({ ir: "/entrar" });
});

test.each([
  ["solicitante", "/fila"],
  ["solicitante", "/contas"],
  ["atendente", "/contas"],
  ["atendente", "/abrir"],
  ["admin", "/canhotos"],
  ["admin", "/nao-existe"],
] as const)("%s não abre %s", (perfil, caminho) => {
  expect(resolver(caminho, com(perfil))).toEqual({ ir: telaInicial(perfil) });
});

test("a ficha exige um número válido", () => {
  expect(resolver("/ficha/48", com("solicitante"))).toEqual({ tela: "ficha", id: 48 });
  expect(resolver("/ficha/2147483647", com("admin"))).toEqual({ tela: "ficha", id: 2147483647 });
  for (const ruim of ["abc", "0", "1.5", "-1", "2147483648", "", "48/x"]) {
    expect(resolver(`/ficha/${ruim}`, com("admin"))).toEqual({ ir: "/fila" });
  }
});

test.each([
  "//site.com",
  "https://site.com",
  "/\\site.com",
  "javascript:alert(1)",
  "/entrar",
  "/",
  "/nao-existe",
  "/contas",
  "/contas?a=/fila",
  "/nao-existe?a=/fila",
  "",
  null,
])("volta=%p é ignorado", (volta) => {
  expect(destinoSeguro(volta, "atendente")).toBe("/fila");
});

test("volta para um endereço permitido", () => {
  expect(destinoSeguro("/ficha/48", "atendente")).toBe("/ficha/48");
  expect(destinoSeguro("/contas", "admin")).toBe("/contas");
  expect(destinoSeguro("/fila?situacao=fechado", "atendente")).toBe("/fila?situacao=fechado");
});

test("o menu mostra só o que o perfil acessa", () => {
  const textos = (perfil: Perfil) => linksDoMenu(perfil).map((link) => link.texto);
  expect(textos("solicitante")).toEqual(["Meus chamados", "Abrir chamado", "Trocar senha"]);
  expect(textos("atendente")).toEqual(["Fila", "Trocar senha"]);
  expect(textos("admin")).toEqual(["Fila", "Contas", "Trocar senha"]);
});

test("cada tela tem o seu título", () => {
  expect(tituloDaTela({ tela: "entrar" })).toBe("Entrar");
  expect(tituloDaTela({ tela: "canhotos" })).toBe("Meus chamados");
  expect(tituloDaTela({ tela: "ficha", id: 48 })).toBe("Ordem de serviço nº 0048");
});
