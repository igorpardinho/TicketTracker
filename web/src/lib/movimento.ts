// A preferência pode mudar com a página aberta, então é lida a cada uso.
export const comMovimento = () => !matchMedia("(prefers-reduced-motion: reduce)").matches;
