import { Elysia } from "elysia";

// Folga sobre o maior texto aceito (5000 caracteres, até 12 bytes cada quando escapados).
export const TAMANHO_MAXIMO = 128 * 1024;

// Cabeçalhos de todas as respostas e recusa de requisições grandes demais.
export const seguranca = (https: boolean) =>
  new Elysia({ name: "seguranca" }).onRequest(({ request, set, status }) => {
    set.headers["x-content-type-options"] = "nosniff";
    set.headers["x-frame-options"] = "DENY";
    set.headers["referrer-policy"] = "same-origin";
    if (https) set.headers["strict-transport-security"] = "max-age=31536000";
    // O servidor do Bun aplica o mesmo limite (`createApp`); isto cobre hospedagens que não o usam.
    if (Number(request.headers.get("content-length")) > TAMANHO_MAXIMO) {
      return status(413, { erro: "Requisição grande demais" });
    }
  });
