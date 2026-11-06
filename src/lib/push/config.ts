// Chaves VAPID do Web Push (SPEC-25, ADR 0010), lidas em tempo de execução: a imagem é
// gerada fora do servidor (ADR 0007), e uma variável NEXT_PUBLIC_ ficaria embutida no
// build. Sem alguma das três, as notificações ficam desligadas e o app segue normal.

export type VapidConfig = {
  publicKey: string;
  privateKey: string;
  subject: string;
};

export function getVapidConfig(): VapidConfig | null {
  const publicKey = process.env.VAPID_PUBLIC_KEY?.trim();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  const subject = process.env.VAPID_SUBJECT?.trim();
  if (!publicKey || !privateKey || !subject) return null;
  return { publicKey, privateKey, subject };
}
