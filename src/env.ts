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

// Variáveis da demonstração pública, além das que a hospedagem já define.
export function loadEnvDemonstracao(source: Record<string, string | undefined>) {
  // Criar banco e usar travas pede a conexão direta. O Neon dá as duas; `DATABASE_URL` é a do pooler.
  const databaseUrl = source.DATABASE_URL_UNPOOLED?.trim() || source.DATABASE_URL?.trim();
  if (!databaseUrl) throw new Error("DATABASE_URL não definida");

  const segredo = (nome: string) => {
    const valor = source[nome]?.trim() ?? "";
    if (valor.length < 32) throw new Error(`${nome} precisa ter pelo menos 32 caracteres`);
    return valor;
  };

  // `CRON_SECRET` é o nome que a Vercel usa ao chamar a tarefa diária.
  return { databaseUrl, segredo: segredo("DEMONSTRACAO_SEGREDO"), segredoDaLimpeza: segredo("CRON_SECRET") };
}
