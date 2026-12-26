import type { Db } from "../db";
import { chamados, comentarios, usuarios } from "../db/schema";

export const SENHA_DA_DEMONSTRACAO = "demonstracao";

// As contas em que se entra sem senha, uma por perfil.
export const PERSONAS = {
  solicitante: { nome: "Ana", email: "ana@exemplo.com" },
  atendente: { nome: "Caio", email: "caio@exemplo.com" },
  admin: { nome: "Renata", email: "renata@exemplo.com" },
} as const;

// Também abrem chamados, mas não têm botão para entrar.
const OUTROS_SOLICITANTES = {
  bruno: { nome: "Bruno", email: "bruno@exemplo.com" },
  livia: { nome: "Lívia", email: "livia@exemplo.com" },
} as const;

type Solicitante = "ana" | keyof typeof OUTROS_SOLICITANTES;
// `ha`: quantas horas antes de o modelo ser montado.
type Fala = { de: Solicitante | "caio" | "renata"; ha: number; texto: string; interno?: true };
type Exemplo = {
  titulo: string;
  descricao: string;
  de: Solicitante;
  status: (typeof chamados.$inferSelect)["status"];
  ha: number;
  conversa: Fala[];
};

// Do mais antigo para o mais novo, como teriam sido numerados.
const EXEMPLOS: Exemplo[] = [
  {
    titulo: "Teclado com teclas soltas", descricao: "As teclas A e S saem do lugar.", de: "ana", status: "fechado", ha: 120,
    conversa: [
      { de: "caio", ha: 118, texto: "Separei um teclado novo. Passo aí depois do almoço." },
      { de: "ana", ha: 99, texto: "Trocado, está ótimo. Obrigada!" },
    ],
  },
  {
    titulo: "Notebook não reconhece o projetor", descricao: "Na sala 2, a tela do projetor fica azul e o notebook não acha nada.", de: "bruno", status: "fechado", ha: 101,
    conversa: [
      { de: "caio", ha: 100, texto: "Tente com o cabo que deixei na gaveta da sala 2." },
      { de: "bruno", ha: 98.5, texto: "Funcionou com esse cabo." },
      { de: "caio", ha: 98, texto: "O cabo antigo está com o conector torto. Joguei fora.", interno: true },
    ],
  },
  {
    titulo: "Instalar o leitor de PDF", descricao: "Preciso assinar documentos e o programa atual só abre.", de: "livia", status: "resolvido", ha: 97,
    conversa: [{ de: "renata", ha: 95, texto: "Instalado. Ele aparece no menu Iniciar com o nome de Leitor." }],
  },
  {
    titulo: "Internet cai na sala de reunião", descricao: "A chamada de vídeo cai a cada dez minutos, em qualquer notebook.", de: "bruno", status: "em_andamento", ha: 76,
    conversa: [
      { de: "caio", ha: 74, texto: "Acontece também com a porta aberta?" },
      { de: "bruno", ha: 73.5, texto: "Com a porta aberta melhora bastante." },
      { de: "caio", ha: 52, texto: "O sinal chega fraco lá. Precisa de mais um ponto de acesso.", interno: true },
      { de: "renata", ha: 50, texto: "Compra aprovada, chega na semana que vem.", interno: true },
      { de: "caio", ha: 49.5, texto: "Vamos instalar um equipamento novo na sala. Até lá, use a sala 3." },
    ],
  },
  {
    titulo: "Senha do e-mail expirou", descricao: "O sistema pede uma senha nova, mas recusa todas que tento.", de: "livia", status: "fechado", ha: 72,
    conversa: [
      { de: "caio", ha: 71.5, texto: "A senha nova precisa ser diferente das cinco últimas." },
      { de: "livia", ha: 71, texto: "Era isso. Consegui trocar." },
    ],
  },
  {
    titulo: "Cadeira do ponto 12 sem rodinha", descricao: "Uma das rodinhas quebrou e a cadeira fica torta.", de: "bruno", status: "resolvido", ha: 53,
    conversa: [{ de: "renata", ha: 47, texto: "Trocamos a cadeira por uma do estoque. Pode conferir?" }],
  },
  {
    titulo: "Telefone do balcão mudo", descricao: "Toca, mas quem liga não nos escuta.", de: "livia", status: "em_andamento", ha: 49,
    conversa: [
      { de: "caio", ha: 46, texto: "Testei com outro fone e continua. Deve ser o aparelho.", interno: true },
      { de: "caio", ha: 45.5, texto: "Vou trocar o aparelho amanhã cedo. Enquanto isso, desvie para o ramal ao lado." },
    ],
  },
  {
    titulo: "Impressora puxa duas folhas", descricao: "Começou ontem, na bandeja de cima.", de: "ana", status: "em_andamento", ha: 26,
    conversa: [
      { de: "caio", ha: 25, texto: "Acontece também pela bandeja de baixo?" },
      { de: "caio", ha: 24.5, texto: "Parece o rolete. Pedir a peça.", interno: true },
      { de: "ana", ha: 23, texto: "Só na de cima." },
    ],
  },
  {
    titulo: "Planilha de férias não abre", descricao: "Diz que o arquivo está em uso por outra pessoa.", de: "bruno", status: "resolvido", ha: 25,
    conversa: [
      { de: "renata", ha: 24, texto: "Estava aberta em um computador que ficou ligado. Fechei, tente de novo." },
    ],
  },
  {
    titulo: "Sem acesso à pasta do financeiro", descricao: "Aparece acesso negado.", de: "ana", status: "resolvido", ha: 22,
    conversa: [
      { de: "renata", ha: 21, texto: "A gerência confirmou que pode liberar.", interno: true },
      { de: "caio", ha: 20.5, texto: "Acesso liberado. Saia do computador e entre de novo para valer." },
    ],
  },
  {
    titulo: "Etiquetas saem desalinhadas", descricao: "O texto sai meio centímetro para a direita e corta o código.", de: "livia", status: "em_andamento", ha: 6,
    conversa: [{ de: "caio", ha: 5, texto: "Qual é o tamanho da etiqueta que está no rolo?" }],
  },
  { titulo: "Computador reinicia sozinho", descricao: "Já foram três vezes hoje, sempre com a planilha grande aberta.", de: "bruno", status: "aberto", ha: 4, conversa: [] },
  { titulo: "Monitor piscando", descricao: "Só de manhã, ao ligar.", de: "ana", status: "aberto", ha: 2, conversa: [] },
  { titulo: "Sistema de ponto fora do ar", descricao: "Ninguém do balcão consegue registrar a entrada.", de: "livia", status: "aberto", ha: 1, conversa: [] },
];

export async function inserirDados(db: Db, agora: Date) {
  const horasAtras = (horas: number) => new Date(agora.getTime() - horas * 60 * 60 * 1000);
  const senhaHash = await Bun.password.hash(SENHA_DA_DEMONSTRACAO);
  const inserir = async (conta: { nome: string; email: string }, perfil: keyof typeof PERSONAS) => {
    const [usuario] = await db.insert(usuarios).values({ ...conta, perfil, senhaHash }).returning({ id: usuarios.id });
    return usuario!.id;
  };
  const contas = {
    ana: await inserir(PERSONAS.solicitante, "solicitante"),
    caio: await inserir(PERSONAS.atendente, "atendente"),
    renata: await inserir(PERSONAS.admin, "admin"),
    bruno: await inserir(OUTROS_SOLICITANTES.bruno, "solicitante"),
    livia: await inserir(OUTROS_SOLICITANTES.livia, "solicitante"),
  };

  for (const { de, ha, conversa, ...chamado } of EXEMPLOS) {
    const [criado] = await db
      .insert(chamados)
      .values({ ...chamado, usuarioId: contas[de], dataCriacao: horasAtras(ha) })
      .returning({ id: chamados.id });
    if (conversa.length === 0) continue;
    await db.insert(comentarios).values(
      conversa.map(({ de: autor, ha: quando, texto, interno }) => ({
        chamadoId: criado!.id, autorId: contas[autor], texto, interno, dataCriacao: horasAtras(quando),
      })),
    );
  }
}
