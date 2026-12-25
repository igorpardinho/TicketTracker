import { join } from "node:path";
import { Elysia, NotFoundError } from "elysia";

// Endereços das telas. Diferem dos da API, que divide o mesmo domínio.
const TELAS = ["/", "/entrar", "/fila", "/canhotos", "/abrir", "/ficha/:id", "/contas", "/senha"];

// Só o que vem deste endereço. O Svelte escreve estilos nos elementos durante as animações.
const POLITICA = [
  "default-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const foraDaDocumentacao = { detail: { hide: true } };

// Serve o front compilado pelo Vite. `pasta` contém index.html e assets/.
export function webRoutes(pasta: string) {
  const rotas = new Elysia().get("/assets/:arquivo", async ({ params }) => {
    // Só nomes simples: nada de barras ou "..", que sairiam da pasta.
    if (!/^[\w-][\w.-]*$/.test(params.arquivo)) throw new NotFoundError();
    const arquivo = Bun.file(join(pasta, "assets", params.arquivo));
    if (!(await arquivo.exists())) throw new NotFoundError();
    // O nome muda a cada versão do conteúdo, então o arquivo nunca fica velho.
    return new Response(arquivo, { headers: { "cache-control": "public, max-age=31536000, immutable" } });
  }, foraDaDocumentacao);

  for (const tela of TELAS) {
    rotas.get(tela, () => new Response(Bun.file(join(pasta, "index.html")), {
      headers: { "cache-control": "no-cache", "content-security-policy": POLITICA },
    }), foraDaDocumentacao);
  }
  return rotas;
}
