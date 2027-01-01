import type { Congregacao } from './tipos';

/**
 * A frente da igreja no Google Street View. O Google deixa mostrar a imagem só dentro da janela dele, sem copiar. Por isso o banco
 * guarda o endereço dessa janela, sempre montado aqui a partir dos números: a imagem, o ponto, para onde olha e a aproximação.
 */
const DO_GOOGLE = /^(<iframe\b[^>]*\bsrc=["'])?https:\/\/(www\.|maps\.)?google\.com(\.br)?\/maps\b/i;
const N = '(-?\\d+(?:\\.\\d+)?)';
const JANELA = new RegExp(`!1s([\\w.:%-]+)!2m2!1d${N}!2d${N}!3f${N}!4f${N}!5f${N}`);
const PAGINA = new RegExp(`/@${N},${N},3a,${N}y(?:,${N}h)?(?:,${N}t)?(?:,${N}r)?/.*?!1s([\\w.:%-]+)!2e0`);

const casas = (n: number, c: number) => String(Number(n.toFixed(c)));
const entre = (n: number, menor: number, maior: number) => Math.min(maior, Math.max(menor, n));

/**
 * Lê o que foi colado: o código de "Incorporar uma imagem" ou o endereço da página do Street View. Devolve o endereço pronto para
 * a janela, ou vazio quando não é uma vista da rua.
 */
export function vistaDaRua(texto: string | null | undefined): string {
  const t = (texto ?? '').trim();
  if (!DO_GOOGLE.test(t)) return '';
  const janela = t.match(JANELA);
  const pagina = janela ? null : t.match(PAGINA);
  if (!janela && !pagina) return '';
  const [imagem, lat, lng, direcao, inclinacao, zoom] = janela
    ? janela.slice(1)
    // A página conta a inclinação a partir do chão e a abertura em graus. Aqui ela vira o que o Google põe no código de incorporar.
    : [pagina![7], pagina![1], pagina![2], pagina![4] ?? 0, Number(pagina![5] ?? 90) - 90, 0.4 - Math.log2(Math.tan((Number(pagina![3]) * Math.PI) / 360))];
  const giro = ((Number(direcao) % 360) + 360) % 360;
  return `https://www.google.com/maps/embed?pb=!6m8!1m7!1s${imagem}!2m2!1d${casas(Number(lat), 7)}!2d${casas(Number(lng), 7)}`
    + `!3f${casas(giro, 2)}!4f${casas(entre(Number(inclinacao), -90, 90), 2)}!5f${casas(entre(Number(zoom), 0, 5), 3)}`;
}

/**
 * A foto que representa a igreja na lista e no alto da página. Uma foto de culto ou do interior só faz esse papel quando não há
 * vista da rua para mostrar a frente.
 */
export const fotoDaFachada = (c: Pick<Congregacao, 'capa_id' | 'capa_fachada' | 'vista_rua'>) => (c.capa_fachada !== false || !c.vista_rua ? c.capa_id : null);

/** O que dizer a quem colou outra coisa. */
export function faltaNaVista(texto: string): string {
  if (vistaDaRua(texto)) return '';
  if (/(maps\.app\.goo\.gl|goo\.gl\/maps)/i.test(texto)) return 'Este é o link curto. Abra-o no computador e copie o endereço inteiro que aparece no alto do navegador.';
  if (DO_GOOGLE.test(texto.trim())) return 'Este endereço é do mapa. Entre no Street View, de frente para a igreja, e copie o endereço de novo.';
  return 'Cole o endereço da página do Street View, no Google Maps.';
}
