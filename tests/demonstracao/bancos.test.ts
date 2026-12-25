import { expect, test } from "bun:test";
import { repetirSeSumir } from "../../src/demonstracao/bancos";

const erro = (code: string) => Object.assign(new Error("x"), { code });

// Só acontece com um usuário comum, como o do Neon: o dos testes é superusuário.
test("medir de novo quando um banco some no meio da medição", async () => {
  let vezes = 0;
  const medir = async () => {
    if (++vezes < 3) throw erro("42704");
    return 7;
  };
  expect(await repetirSeSumir(medir)).toBe(7);
});

test("outro erro, ou o mesmo sem parar, não é escondido", async () => {
  await expect(repetirSeSumir(() => Promise.reject(erro("57014")))).rejects.toMatchObject({ code: "57014" });
  let vezes = 0;
  const sempre = async () => {
    vezes++;
    throw erro("3D000");
  };
  await expect(repetirSeSumir(sempre)).rejects.toMatchObject({ code: "3D000" });
  expect(vezes).toBe(5);
});
