import type { Db } from "../db";
import { chamados, comentarios, usuarios } from "../db/schema";

export const SENHA_DA_DEMONSTRACAO = "demonstracao";

// As contas em que se entra sem senha, uma por perfil.
export const PERSONAS = {
  solicitante: { nome: "Ana", email: "ana@exemplo.com" },
  atendente: { nome: "Caio", email: "caio@exemplo.com" },
  admin: { nome: "Renata", email: "renata@exemplo.com" },
} as const;

export async function inserirDados(db: Db, agora: Date) {
  const horasAtras = (horas: number) => new Date(agora.getTime() - horas * 60 * 60 * 1000);
  const senhaHash = await Bun.password.hash(SENHA_DA_DEMONSTRACAO);
  const inserir = async (perfil: keyof typeof PERSONAS) => {
    const [usuario] = await db.insert(usuarios).values({ ...PERSONAS[perfil], perfil, senhaHash }).returning({ id: usuarios.id });
    return usuario!.id;
  };
  const ana = await inserir("solicitante");
  const caio = await inserir("atendente");
  await inserir("admin");

  const [, emAndamento] = await db.insert(chamados).values([
    { titulo: "Teclado com teclas soltas", descricao: "As teclas A e S saem do lugar.", status: "fechado", usuarioId: ana, dataCriacao: horasAtras(120) },
    { titulo: "Impressora puxa duas folhas", descricao: "Começou ontem, na bandeja de cima.", status: "em_andamento", usuarioId: ana, dataCriacao: horasAtras(26) },
    { titulo: "Sem acesso à pasta do financeiro", descricao: "Aparece acesso negado.", status: "resolvido", usuarioId: ana, dataCriacao: horasAtras(22) },
    { titulo: "Monitor piscando", descricao: "Só de manhã, ao ligar.", usuarioId: ana, dataCriacao: horasAtras(2) },
  ]).returning({ id: chamados.id });

  await db.insert(comentarios).values([
    { chamadoId: emAndamento!.id, autorId: caio, texto: "Acontece também pela bandeja de baixo?", dataCriacao: horasAtras(25) },
    { chamadoId: emAndamento!.id, autorId: caio, texto: "Parece o rolete. Pedir a peça.", interno: true, dataCriacao: horasAtras(24.5) },
    { chamadoId: emAndamento!.id, autorId: ana, texto: "Só na de cima.", dataCriacao: horasAtras(23) },
  ]);
}
