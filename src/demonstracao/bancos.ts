import postgres from "postgres";

// Começo do nome dos bancos na demonstração publicada.
export const PREFIXO_PUBLICADO = "demo_";

export const BANCO_INEXISTENTE = "3D000";

export const codigoDoErro = (error: unknown) =>
  error instanceof Error && "code" in error && typeof error.code === "string" ? error.code : undefined;

// Cria, copia e apaga os bancos da demonstração. Todos começam com `prefixo`, e nenhum outro é alcançado.
export function criarBancos({ url, prefixo }: { url: string; prefixo: string }) {
  const admin = postgres(url, { max: 3, idle_timeout: 10, onnotice: () => {} });

  // Nome de banco não pode ser parâmetro de consulta, então só passa o que não precisa de aspas.
  const conferido = (banco: string) => {
    if (!/^[a-z0-9_]{1,63}$/.test(banco) || !banco.startsWith(prefixo)) throw new Error("Nome de banco inválido");
    return banco;
  };

  return {
    nome: (tipo: "modelo" | "visita", id: string) => conferido(`${prefixo}${tipo}_${id}`),
    urlDe(banco: string) {
      const endereco = new URL(url);
      endereco.pathname = `/${conferido(banco)}`;
      return endereco.href;
    },
    async criar(banco: string) {
      await admin.unsafe(`create database ${conferido(banco)}`);
    },
    async copiar(modelo: string, banco: string) {
      await admin.unsafe(`create database ${conferido(banco)} template ${conferido(modelo)}`);
    },
    // O Postgres só copia um banco sem conexões abertas.
    async fechar(banco: string) {
      await admin.unsafe(`alter database ${conferido(banco)} with allow_connections false`);
      await admin`select pg_terminate_backend(pid) from pg_stat_activity where datname = ${banco} and usename = current_user`;
    },
    async apagar(banco: string) {
      await admin.unsafe(`drop database if exists ${conferido(banco)} with (force)`);
    },
    async listar(tipo: "modelo" | "visita" | "" = "") {
      const linhas = await admin<{ datname: string }[]>`
        select datname from pg_database where starts_with(datname, ${tipo ? `${prefixo}${tipo}_` : prefixo}) order by datname`;
      return linhas.map(({ datname }) => datname);
    },
    tamanhoTotal: () =>
      repetirSeSumir(async () => {
        const [linha] = await admin<{ bytes: number }[]>`
          select coalesce(sum(pg_database_size(oid)), 0)::float8 as bytes from pg_database where starts_with(datname, ${prefixo})`;
        return linha!.bytes;
      }),
    encerrar: () => admin.end(),
  };
}

export type Bancos = ReturnType<typeof criarBancos>;

// Medir um banco que está sendo apagado dá erro para quem não é superusuário.
export async function repetirSeSumir<T>(tarefa: () => Promise<T>, tentativas = 5): Promise<T> {
  try {
    return await tarefa();
  } catch (error) {
    if (tentativas <= 1 || !["42704", BANCO_INEXISTENTE].includes(codigoDoErro(error) ?? "")) throw error;
    return repetirSeSumir(tarefa, tentativas - 1);
  }
}
