// A demonstração, com o front dela compilado e bancos só dos testes de tela. Iniciado pelo Playwright:
// servidor-demonstracao.ts <porta>
import { createDemonstracao } from "../../src/demonstracao/app";
import { LIMITES } from "../../src/demonstracao/visitas";
import { abrirDemonstracaoDeTeste } from "../helpers/demonstracao";

const demo = await abrirDemonstracaoDeTeste("e2e");
await demo.montar();

createDemonstracao({
  controle: demo.controle,
  bancos: demo.bancos,
  segredo: "segredo-de-teste",
  segredoDaLimpeza: "segredo-da-limpeza",
  cookieSeguro: false,
  web: "web/dist-demonstracao",
  // Todos os testes vêm do mesmo endereço.
  limites: { ...LIMITES, novasPorHora: 1_000 },
}).app.listen(Number(process.argv[2]));
