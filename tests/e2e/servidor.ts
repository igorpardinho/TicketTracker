// API com o front compilado e um banco só dos testes de tela. Iniciado pelo Playwright.
import { createApp } from "../../src/app";
import { usuarios } from "../../src/db/schema";
import { senhaHash } from "../helpers/api";
import { abrirBancoDeTeste } from "../helpers/banco";

const { db } = await abrirBancoDeTeste("e2e");
const hash = await senhaHash;

await db.insert(usuarios).values(
  [
    { nome: "Ana", perfil: "solicitante" as const },
    { nome: "Caio", perfil: "atendente" as const },
    { nome: "Renata", perfil: "admin" as const },
    // Só para o limite de tentativas: a conta fica bloqueada.
    { nome: "Bruno", perfil: "solicitante" as const },
    { nome: "Davi", perfil: "solicitante" as const, ativo: false },
  ].map((usuario) => ({ ...usuario, email: `${usuario.nome.toLowerCase()}@empresa.com`, senhaHash: hash })),
);

createApp({ db, cookieSeguro: false, web: "web/dist" }).listen(3100);
