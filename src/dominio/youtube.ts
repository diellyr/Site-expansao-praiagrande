/** Aceita o endereço inteiro (vídeo, short, ao vivo, compartilhamento) ou só o código do vídeo. */
export function idYoutube(texto: string | null | undefined): string {
  const t = (texto ?? '').trim();
  if (/^[\w-]{11}$/.test(t)) return t;
  return t.match(/(?:youtu\.be\/|v=|\/shorts\/|\/embed\/|\/live\/|\/v\/)([\w-]{11})/)?.[1] ?? '';
}
