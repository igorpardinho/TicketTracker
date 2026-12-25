// O que importa aqui de uma `Falha`. Sem importar `api.ts`, que só existe no navegador.
type Recusa = { status: number; texto: string; codigo: string | null };

export const NAO_CONFIRMOU = "O servidor não confirmou o envio. Pode enviar de novo: nada será repetido";
export const JA_ENVIADO = "O texto anterior já tinha sido enviado. Para enviar também este, envie de novo";
export const FECHOU_ANTES = "O chamado foi fechado. Veja na conversa se a sua mensagem chegou antes";

// Um UUID v4. `crypto.randomUUID` só existe em HTTPS e em localhost, e sem ele não daria para enviar nada.
export function novaChave() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
}

// A chave já serviu a um envio com outro texto, que chegou sem a confirmação voltar.
export const jaEnviado = ({ codigo }: Recusa) => codigo === "chave_reutilizada";

export function avisoDoEnvio(falha: Recusa) {
  if (falha.status === 0) return NAO_CONFIRMOU;
  return jaEnviado(falha) ? JA_ENVIADO : falha.texto;
}

// Com o chamado fechado, não há mais botão para enviar de novo.
export const avisoComChamadoFechado = (aviso: string | null) =>
  aviso === NAO_CONFIRMOU || aviso === JA_ENVIADO ? FECHOU_ANTES : aviso;
