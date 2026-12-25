// Sobe a API e o Vite juntos. Quando um termina, encerra o outro.
const processos = [
  Bun.spawn(["bun", "--watch", "src/index.ts"], { stdio: ["ignore", "inherit", "inherit"] }),
  Bun.spawn(["bun", "--bun", "vite", "--config", "web/vite.config.ts"], { stdio: ["ignore", "inherit", "inherit"] }),
];

const encerrar = () => processos.forEach((processo) => processo.kill());
process.on("SIGINT", encerrar);
process.on("SIGTERM", encerrar);

console.log("Front em http://localhost:5173");
const codigo = await Promise.race(processos.map((processo) => processo.exited));
encerrar();
await Promise.all(processos.map((processo) => processo.exited));
process.exit(codigo);

export {};
