export const numero = (id: number) => String(id).padStart(4, "0");

// Sem `fuso`, usa o do navegador.
export const dataHora = (iso: string, fuso?: string) =>
  new Date(iso).toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: fuso,
  });
