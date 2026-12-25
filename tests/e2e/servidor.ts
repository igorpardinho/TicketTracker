// API com o front compilado e um banco só dos testes de tela. Iniciado pelo Playwright: servidor.ts <porta> <banco>
import { createApp } from "../../src/app";
import { chamados, comentarios, usuarios } from "../../src/db/schema";
import { senhaHash } from "../helpers/api";
import { abrirBancoDeTeste } from "../helpers/banco";

const [porta, banco] = process.argv.slice(2);
const { db } = await abrirBancoDeTeste(banco!);
const hash = await senhaHash;

const pessoas = await db.insert(usuarios).values(
  [
    { nome: "Ana", perfil: "solicitante" as const },
    { nome: "Caio", perfil: "atendente" as const },
    { nome: "Renata", perfil: "admin" as const },
    // Só para o limite de tentativas: a conta fica bloqueada.
    { nome: "Bruno", perfil: "solicitante" as const },
    { nome: "Davi", perfil: "solicitante" as const, ativo: false },
    { nome: "Elisa", perfil: "solicitante" as const },
  ].map((usuario) => ({ ...usuario, email: `${usuario.nome.toLowerCase()}@empresa.com`, senhaHash: hash })),
).returning({ id: usuarios.id, nome: usuarios.nome });
const id = (nome: string) => pessoas.find((pessoa) => pessoa.nome === nome)!.id;

// Os testes contam com estes números e situações. Quem precisar de outros altera a resposta com `page.route`.
await db.insert(chamados).values([
  {
    titulo: "Impressora do 2º andar puxa duas folhas",
    descricao: "Começou ontem.\nJá troquei o papel e limpei a bandeja.",
    status: "em_andamento",
    usuarioId: id("Ana"),
    dataCriacao: new Date("2026-12-22T12:14:00Z"),
  },
  { titulo: "Sem acesso ao e-mail", descricao: "A senha não funciona.", usuarioId: id("Elisa") },
  { titulo: "Troca de teclado", descricao: "Teclas soltas.", status: "fechado", usuarioId: id("Ana") },
  { titulo: "Monitor piscando", descricao: "Só de manhã.", usuarioId: id("Elisa") },
]);
await db.insert(comentarios).values([
  { chamadoId: 1, autorId: id("Caio"), texto: "Acontece também pela bandeja de baixo?" },
  { chamadoId: 1, autorId: id("Caio"), texto: "Parece o rolete de tração.", interno: true },
  { chamadoId: 1, autorId: id("Ana"), texto: "Só na de cima. Pela de baixo sai normal." },
  { chamadoId: 1, autorId: id("Renata"), texto: "Tem um rolete no armário do 1º andar.", interno: true },
]);

createApp({ db, cookieSeguro: false, web: "web/dist" }).listen(Number(porta));
