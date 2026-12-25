export function loadEnv(source: Record<string, string | undefined>) {
  const databaseUrl = source.DATABASE_URL?.trim();
  if (!databaseUrl) {
    throw new Error("DATABASE_URL não definida. Copie .env.example para .env e ajuste os valores.");
  }

  const port = Number(source.PORT?.trim() || 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`PORT inválida: "${source.PORT}". Use um número de 1 a 65535.`);
  }

  const cookieSecure = source.COOKIE_SECURE?.trim() || "true";
  if (cookieSecure !== "true" && cookieSecure !== "false") {
    throw new Error(`COOKIE_SECURE inválida: "${cookieSecure}". Use true ou false.`);
  }

  return { databaseUrl, port, cookieSeguro: cookieSecure === "true" };
}
