import { expect, test } from "bun:test";
import { acoesDaEquipe } from "../../web/src/lib/ficha";

test("cada situação oferece as mudanças que a API aceita", () => {
  expect(acoesDaEquipe("aberto")).toEqual([{ para: "em_andamento", texto: "Começar atendimento" }]);
  expect(acoesDaEquipe("em_andamento")).toEqual([{ para: "resolvido", texto: "Marcar como resolvido" }]);
  expect(acoesDaEquipe("resolvido")).toEqual([
    { para: "fechado", texto: "Fechar chamado", confirmar: "Confirmar: é definitivo" },
    { para: "aberto", texto: "Reabrir" },
  ]);
  expect(acoesDaEquipe("fechado")).toEqual([]);
});
