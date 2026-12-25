import type { Db } from "../../db";
import { ContaDesativadaError, CredenciaisInvalidasError, SenhaAtualIncorretaError } from "./erros";
import { buscarContaPorEmail, travarConta, trocarHash } from "./repositorio";
import { encerrarOutrasSessoes, iniciarSessao } from "./sessoes";
import { esquecerTentativa, registrarTentativa } from "./tentativas";

type Credenciais = { email: string; senha: string; origem: string };
type TrocaDeSenha = { email: string; origem: string; token: string; senhaAtual: string; novaSenha: string };

// Verificado quando o e-mail não existe, para o tempo de resposta não revelar quais têm conta.
const hashFicticio = Bun.password.hash(crypto.randomUUID());

// Confere a senha e devolve o usuário e o hash conferido, ou undefined se o e-mail ou a senha estiverem errados.
// O cálculo é lento e fica fora de transação: quem gravar algo depois exige que `senhaHash` ainda seja o atual.
async function conferirSenha(db: Db, { email, senha, origem }: Credenciais) {
  await registrarTentativa(db, email, origem);
  const conta = await buscarContaPorEmail(db, email);
  const senhaCorreta = await Bun.password.verify(senha, conta?.senhaHash ?? (await hashFicticio));
  if (!conta || !senhaCorreta) return undefined;
  await esquecerTentativa(db, email, origem);
  return conta;
}

export async function entrar(db: Db, credenciais: Credenciais) {
  const conferida = await conferirSenha(db, credenciais);
  if (!conferida) throw new CredenciaisInvalidasError();

  return db.transaction(async (tx) => {
    // A trava faz a sessão esperar uma redefinição de senha ou desativação em andamento, que encerra as que já existem.
    // Ela precisa durar até a sessão ser gravada: antes disso, a do admin não a encontraria para encerrar.
    const atual = await travarConta(tx, conferida.usuario.id);
    if (atual?.senhaHash !== conferida.senhaHash) throw new CredenciaisInvalidasError();
    if (!atual.usuario.ativo) throw new ContaDesativadaError();
    return { token: await iniciarSessao(tx, atual.usuario.id), usuario: atual.usuario };
  });
}

// Mantém a sessão do token informado e encerra as demais.
export async function trocarSenha(db: Db, { email, origem, token, senhaAtual, novaSenha }: TrocaDeSenha) {
  const conferida = await conferirSenha(db, { email, origem, senha: senhaAtual });
  if (!conferida) throw new SenhaAtualIncorretaError();
  const { id } = conferida.usuario;

  const novoHash = await Bun.password.hash(novaSenha);
  await db.transaction(async (tx) => {
    const trocou = await trocarHash(tx, id, { de: conferida.senhaHash, para: novoHash });
    if (!trocou) throw new SenhaAtualIncorretaError();
    await encerrarOutrasSessoes(tx, id, token);
  });
}
