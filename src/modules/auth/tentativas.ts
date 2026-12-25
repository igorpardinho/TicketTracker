import type { Conexao } from "../../db";
import { TentativasExcedidasError } from "./erros";
import { apagarTentativas, apagarTentativasVencidas, descontarDasSomas, somarTentativa } from "./repositorio";

// Erros aceitos por prazo. O principal é por conta e endereço: errar a senha de alguém não o impede de entrar de outro lugar.
const MAXIMO_POR_CONTA_E_ORIGEM = 5;
// Quem testa muitas contas de um endereço só. Tem folga para uma empresa inteira atrás do mesmo endereço.
const MAXIMO_POR_ORIGEM = 30;
// Quem testa uma conta a partir de muitos endereços.
const MAXIMO_POR_CONTA = 100;
const BLOQUEIO_SEGUNDOS = 15 * 60;

// Conta a tentativa antes de conferir a senha, para requisições simultâneas não passarem do limite.
export async function registrarTentativa(db: Conexao, email: string, origem: string) {
  await apagarTentativasVencidas(db);
  const expiraEm = new Date(Date.now() + BLOQUEIO_SEGUNDOS * 1000);

  const contar = async (chave: { email: string; origem: string }, maximo: number) => {
    const registro = await somarTentativa(db, { ...chave, expiraEm });
    if (registro.tentativas > maximo) {
      throw new TentativasExcedidasError(Math.max(1, Math.ceil((registro.expiraEm.getTime() - Date.now()) / 1000)));
    }
  };
  // A soma da conta vem por último: quem já foi barrado antes não pode aumentá-la e trancar a pessoa para todos.
  await contar({ email: "", origem }, MAXIMO_POR_ORIGEM);
  await contar({ email, origem }, MAXIMO_POR_CONTA_E_ORIGEM);
  await contar({ email, origem: "" }, MAXIMO_POR_CONTA);
}

// Senha certa: zera os erros da pessoa neste endereço e devolve só esta tentativa às somas.
export async function esquecerTentativa(db: Conexao, email: string, origem: string) {
  await apagarTentativas(db, email, origem);
  await descontarDasSomas(db, email, origem);
}

// Tira o bloqueio da conta em todos os endereços.
export async function liberarConta(db: Conexao, email: string) {
  await apagarTentativas(db, email);
}
