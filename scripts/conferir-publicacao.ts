// Usa uma demonstração publicada como uma pessoa usaria, e falha se algo não funciona.
// Uso: bun scripts/conferir-publicacao.ts <endereço>
import { resumirErro } from "../src/log";

type Opcoes = {
  pedir?: (request: Request) => Promise<Response>;
  // Vão em todos os pedidos, como o que abre um endereço reservado da Vercel.
  cabecalhos?: Record<string, string>;
  esperaMs?: number;
  registrar?: (mensagem: string) => void;
};

const TENTATIVAS = 10;
const TITULO = "Conferência da publicação";
// Está em `web/src/telas/Capa.svelte`.
const FRASE_DA_CAPA = "Entre e mexa à vontade";
// Fechados para o público: código-fonte, documentação e a limpeza sem segredo.
const FECHADOS = ["/index.js", "/package.json", "/vercel.json", "/src/app.ts", "/web/index.html", "/openapi", "/demonstracao/limpeza"];

export async function conferir(
  base: string,
  { pedir = fetch, cabecalhos = {}, esperaMs = 3_000, registrar = console.log }: Opcoes = {},
) {
  const cookies = new Map<string, string>();

  async function chamar(metodo: string, caminho: string, corpo?: unknown) {
    const res = await pedir(
      new Request(new URL(caminho, base).href, {
        method: metodo,
        headers: {
          ...cabecalhos,
          ...(corpo === undefined ? {} : { "content-type": "application/json" }),
          cookie: [...cookies].map(([nome, valor]) => `${nome}=${valor}`).join("; "),
        },
        body: corpo === undefined ? undefined : JSON.stringify(corpo),
        redirect: "manual",
        signal: AbortSignal.timeout(30_000),
      }),
    );
    for (const linha of res.headers.getSetCookie()) {
      const [nome = "", valor = ""] = linha.split(";")[0]!.split("=");
      cookies.set(nome, valor);
    }
    return res;
  }

  async function exigir(oQue: string, status: number, metodo: string, caminho: string, corpo?: unknown) {
    const res = await chamar(metodo, caminho, corpo);
    if (res.status !== status) throw new Error(`${oQue}: esperava ${status}, veio ${res.status}`);
    registrar(`ok: ${oQue}`);
    return res;
  }

  // A primeira resposta demora: a função e o banco podem estar dormindo.
  for (let tentativa = 1; ; tentativa++) {
    const status = await chamar("GET", "/health").then((res) => res.status, () => "sem resposta");
    if (status === 200) break;
    if (tentativa === TENTATIVAS) throw new Error(`/health: esperava 200, veio ${status}`);
    await Bun.sleep(esperaMs);
  }
  registrar("ok: /health");

  const pagina = await exigir("a página abre", 200, "GET", "/");
  if (!pagina.headers.get("content-security-policy")) throw new Error("A página está sem a política de segurança");
  const script = /<script[^>]+src="([^"]+)"/.exec(await pagina.text())?.[1];
  if (!script) throw new Error("A página não carrega nenhum script");
  const codigo = await exigir(`${script} abre`, 200, "GET", script);
  // O front normal também abriria, mas sem os botões que entram sem senha.
  if (!(await codigo.text()).includes(FRASE_DA_CAPA)) throw new Error("A página publicada não é a da demonstração");
  for (const caminho of FECHADOS) await exigir(`${caminho} está fechado`, 404, "GET", caminho);

  await exigir("entrar como solicitante", 200, "POST", "/demonstracao/entrar", { perfil: "solicitante" });
  const aberto = await exigir("abrir um chamado", 201, "POST", "/chamados", {
    titulo: TITULO,
    descricao: "Aberto pela esteira de entrega.",
  });
  const { id } = (await aberto.json()) as { id: number };
  await exigir("trocar para atendente", 200, "POST", "/demonstracao/entrar", { perfil: "atendente" });
  await exigir("assumir o chamado", 200, "PATCH", `/chamados/${id}/status`, { status: "em_andamento" });
  await exigir("a lista abre", 200, "GET", "/chamados");
  await exigir("recomeçar", 200, "POST", "/demonstracao/recomecar", { perfil: "atendente" });
  const lista = await exigir("a lista abre de novo", 200, "GET", "/chamados");
  if ((await lista.text()).includes(TITULO)) throw new Error("Depois de recomeçar, o chamado aberto continua na lista");
}

if (import.meta.main) {
  const base = process.argv[2];
  const passe = process.env.VERCEL_AUTOMATION_BYPASS_SECRET;
  try {
    if (!base) throw new Error("Informe o endereço");
    await conferir(base, { cabecalhos: passe ? { "x-vercel-protection-bypass": passe } : {} });
    console.log("Publicação conferida.");
  } catch (error) {
    console.error(resumirErro(error));
    process.exit(1);
  }
}
