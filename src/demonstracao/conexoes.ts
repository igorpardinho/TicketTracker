import { createApp } from "../app";
import { createDb } from "../db";
import type { Bancos } from "./bancos";

type Opcoes = { bancos: Pick<Bancos, "urlDe">; cookieSeguro: boolean; proxyConfiavel: boolean; maximo?: number };

// Guarda o sistema montado para as visitas mais recentes, porque montá-lo a cada pedido custaria caro.
export function criarConexoes({ bancos, cookieSeguro, proxyConfiavel, maximo = 20 }: Opcoes) {
  const montar = (banco: string) => {
    // Poucas conexões, e só enquanto há uso: o limite do servidor é dividido por todas as visitas.
    const { db, client } = createDb(bancos.urlDe(banco), { max: 2, idle_timeout: 20 });
    return { db, client, app: createApp({ db, cookieSeguro, proxyConfiavel }), emUso: 0 };
  };
  type Conexao = ReturnType<typeof montar>;
  // Da menos para a mais recente.
  const abertas = new Map<string, Conexao>();

  function retirar(banco: string, conexao: Conexao) {
    abertas.delete(banco);
    return conexao.client.end({ timeout: 5 });
  }

  return {
    quantas: () => abertas.size,
    async usar<T>(banco: string, tarefa: (conexao: Pick<Conexao, "db" | "app">) => Promise<T>) {
      const conexao = abertas.get(banco) ?? montar(banco);
      abertas.delete(banco);
      abertas.set(banco, conexao);
      conexao.emUso++;
      try {
        return await tarefa(conexao);
      } finally {
        conexao.emUso--;
        for (const [outro, candidata] of abertas) {
          if (abertas.size <= maximo) break;
          if (candidata.emUso === 0) void retirar(outro, candidata);
        }
      }
    },
    async fechar(banco: string) {
      const conexao = abertas.get(banco);
      if (conexao) await retirar(banco, conexao);
    },
    async encerrar() {
      await Promise.all([...abertas].map(([banco, conexao]) => retirar(banco, conexao)));
    },
  };
}

export type Conexoes = ReturnType<typeof criarConexoes>;
