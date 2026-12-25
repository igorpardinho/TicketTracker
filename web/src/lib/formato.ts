export const numero = (id: number) => String(id).padStart(4, "0");

export const hora = (data: Date, fuso?: string) =>
  data.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: fuso });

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
