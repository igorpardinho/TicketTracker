export function loadEnv(source: Record<string, string | undefined>) {
  const databaseUrl = source.DATABASE_URL?.trim();
  if (!databaseUrl) {
    throw new Error("DATABASE_URL não definida. Copie .env.example para .env e ajuste os valores.");
  }

  const port = Number(source.PORT?.trim() || 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`PORT inválida: "${source.PORT}". Use um número de 1 a 65535.`);
  }

  const ligada = (nome: string, padrao: "true" | "false") => {
    const valor = source[nome]?.trim() || padrao;
    if (valor !== "true" && valor !== "false") throw new Error(`${nome} inválida: "${valor}". Use true ou false.`);
    return valor === "true";
  };

  return {
    databaseUrl,
    port,
    cookieSeguro: ligada("COOKIE_SECURE", "true"),
    documentacao: ligada("DOCUMENTACAO", "false"),
    proxyConfiavel: ligada("PROXY_CONFIAVEL", "false"),
  };
}
