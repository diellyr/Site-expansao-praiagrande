const MAPA: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const escapar = (t: string) => t.replace(/[&<>"']/g, (c) => MAPA[c]);

const EMAIL = /[\w.+-]+@[\w-]+\.[\w.-]*\w/;
const LINK = /https?:\/\/[^\s<]+[^\s<.,;:!?)”"']/;
const TRECHOS = new RegExp(`(${LINK.source})|(${EMAIL.source})|\\*([^*\\n]+)\\*|(?<![\\wÀ-ú])_([^_\\n]+)_(?![\\wÀ-ú])`, 'g');

/** Formatação igual à do WhatsApp: *negrito*, _itálico_ e links automáticos. Todo o resto é escapado. */
export function formatarLinha(linha: string): string {
  // Texto colado de outros lugares costuma vir com **dois asteriscos**.
  const t = linha.replace(/\*\*([^*\n]+)\*\*/g, '*$1*');
  let saida = '';
  let fim = 0;
  for (const m of t.matchAll(TRECHOS)) {
    saida += escapar(t.slice(fim, m.index));
    if (m[1]) saida += `<a href="${escapar(m[1])}" rel="noopener" target="_blank">${escapar(m[1].replace(/^https?:\/\/(www\.)?/, ''))}</a>`;
    else if (m[2]) saida += `<a href="mailto:${escapar(m[2])}">${escapar(m[2])}</a>`;
    else if (m[3]) saida += `<strong>${escapar(m[3])}</strong>`;
    else if (m[4]) saida += `<em>${escapar(m[4])}</em>`;
    fim = m.index! + m[0].length;
  }
  return saida + escapar(t.slice(fim));
}

/**
 * Converte o texto escrito no painel em HTML seguro.
 * Linha em branco separa parágrafos, "# " vira título, "- " vira lista e "1. " vira lista numerada.
 */
export function formatarTexto(texto: string | null | undefined, titulo = 'h2'): string {
  if (!texto) return '';
  const saida: string[] = [];
  let paragrafo: string[] = [];
  let lista: { tag: 'ul' | 'ol'; itens: string[] } | null = null;
  const fechar = () => {
    if (paragrafo.length) saida.push(`<p>${paragrafo.map(formatarLinha).join('<br>')}</p>`);
    if (lista) saida.push(`<${lista.tag}>${lista.itens.map((i) => `<li>${formatarLinha(i)}</li>`).join('')}</${lista.tag}>`);
    paragrafo = [];
    lista = null;
  };
  for (const bruta of texto.replace(/\r/g, '').split('\n')) {
    const linha = bruta.trim();
    const t = linha.match(/^#{1,3}\s+(.+)$/);
    const m = linha.match(/^[-•]\s+(.+)$/);
    const n = linha.match(/^\d{1,2}[.)]\s+(.+)$/);
    if (!linha) fechar();
    else if (t) {
      fechar();
      saida.push(`<${titulo}>${formatarLinha(t[1])}</${titulo}>`);
    } else if (m || n) {
      const tag = m ? 'ul' : 'ol';
      if (paragrafo.length || (lista && lista.tag !== tag)) fechar();
      lista ??= { tag, itens: [] };
      lista.itens.push((m || n)![1]);
    } else {
      if (lista) fechar();
      paragrafo.push(linha);
    }
  }
  fechar();
  return saida.join('\n');
}

/** Separa um texto comprido nas partes abertas por "# Título". O que vem antes do primeiro título é uma parte sem nome. */
export function emPartes(texto: string | null | undefined): { titulo: string; corpo: string }[] {
  const partes = [{ titulo: '', corpo: '' }];
  for (const linha of (texto ?? '').replace(/\r/g, '').split('\n')) {
    const t = linha.trim().match(/^#{1,3}\s+(.+)$/);
    if (t) partes.push({ titulo: textoPuro(t[1]), corpo: '' });
    else partes[partes.length - 1].corpo += `${linha}\n`;
  }
  return partes.filter((p) => p.titulo || p.corpo.trim());
}

/** Tira a formatação, para resumos e metadados. */
export function textoPuro(texto: string | null | undefined, limite = 0): string {
  const t = (texto ?? '').replace(/[*_#]/g, '').replace(/^\s*[-•]\s+/gm, '').replace(/\s+/g, ' ').trim();
  if (!limite || t.length <= limite) return t;
  return t.slice(0, t.lastIndexOf(' ', limite)).replace(/[,;:.]$/, '') + '…';
}

/** Versículo com o nome de Deus em versalete, como nas Bíblias impressas. */
export function formatarVersiculo(texto: string): string {
  return formatarLinha(texto).replace(/\bSENHOR\b/g, '<span class="senhor">Senhor</span>');
}

export function criarSlug(texto: string): string {
  return texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
}
