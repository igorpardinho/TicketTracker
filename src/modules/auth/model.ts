import { t } from "elysia";

export const loginModel = t.Object({
  email: t.String({ minLength: 1, maxLength: 255 }),
  senha: t.String({ minLength: 1, maxLength: 128 }),
});
