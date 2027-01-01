import type { Congregacao, Evento } from './tipos';
import type { Site } from '../servicos/site';
import { diaDaSemana, faixaDeHorario, local, MESES } from './datas';
import { textoPuro } from './texto';

const enc = encodeURIComponent;
const utc = (i: string | number) => new Date(i).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

export const linkMapa = (endereco: string) => `https://www.google.com/maps/search/?api=1&query=${enc(endereco)}`;
/** Com o ponto da congregação, o Waze vai direto à porta. O endereço escrito depende do nome que ele dá à rua, que pode ser outro. */
export const linkWaze = (endereco: string, c?: Pick<Congregacao, 'lat' | 'lng'>) =>
  `https://waze.com/ul?${c?.lat && c.lng ? `ll=${c.lat},${c.lng}` : `q=${enc(endereco)}`}&navigate=yes`;
export const linkWhatsApp = (texto: string) => `https://wa.me/?text=${enc(texto)}`;

/** Conversa com um número. Só com DDD, ganha o código do Brasil; número incompleto não vira link. */
export function conversaWhatsApp(telefone: string, texto = ''): string | null {
  const n = telefone.replace(/\D/g, '').replace(/^0+/, '');
  const completo = n.length === 10 || n.length === 11 ? `55${n}` : n;
  return completo.length < 12 ? null : `https://wa.me/${completo}${texto && `?text=${enc(texto)}`}`;
}

/** Endereço de um encontro do jeito que os aplicativos de mapa entendem. */
export function enderecoDoEvento(e: Evento, site: Site): string {
  const l = site.lugar(e);
  return [l.endereco, l.congregacao && !e.endereco ? l.congregacao.bairro : '', l.cidade, 'SP'].filter(Boolean).join(', ');
}

/** Mapa do encontro. Sem rua cadastrada, ou em encontro on-line, não há para onde levar. */
export function mapaDoEvento(e: Evento, site: Site): string | null {
  return !e.online && site.lugar(e).endereco.trim() ? linkMapa(enderecoDoEvento(e, site)) : null;
}

/** Nome e endereço numa linha só, sem repetir a cidade quando é só isso que se sabe. */
const ondeFica = (l: ReturnType<Site['lugar']>) => [...new Set([l.nome, l.completo])].filter(Boolean).join(', ');

export function linkGoogleAgenda(e: Evento, site: Site, url: string): string {
  const l = site.lugar(e);
  const p = new URLSearchParams({
    action: 'TEMPLATE',
    text: e.titulo,
    dates: `${utc(e.inicio)}/${utc(site.fimDe(e))}`,
    details: [textoPuro(e.descricao), url].filter(Boolean).join('\n\n'),
    location: ondeFica(l),
  });
  return `https://calendar.google.com/calendar/render?${p}`;
}

/** Texto pronto para convidar um amigo pelo WhatsApp. */
export function convite(e: Evento, site: Site, url: string): string {
  const d = local(e.inicio);
  const linhas = [`*${e.titulo}*`, `${diaDaSemana(e.inicio)}, ${d.dia} de ${MESES[d.mes - 1]}, ${faixaDeHorario(e.inicio, e.fim)}`, site.lugarCurto(e)];
  return `${linhas.join('\n')}\n\nVamos juntos? ${url}`;
}

const escaparICS = (t: string) => t.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1');

/** Quebra as linhas em 75 bytes, como o formato iCalendar pede. */
function dobrar(linha: string): string {
  const bytes = new TextEncoder();
  let saida = '';
  let atual = '';
  for (const c of linha) {
    if (bytes.encode(atual + c).length > 73) { saida += `${atual}\r\n `; atual = ''; }
    atual += c;
  }
  return saida + atual;
}

/** Arquivo de agenda que o celular, o Google e o Outlook entendem. */
export function gerarICS(eventos: Evento[], site: Site, origem: string, nome = `Agenda ${site.config.nome}`): string {
  const agora = utc(Date.now());
  const linhas = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Expansao Praia Grande//Agenda//PT', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    `X-WR-CALNAME:${escaparICS(nome)}`, 'X-WR-TIMEZONE:America/Sao_Paulo', 'REFRESH-INTERVAL;VALUE=DURATION:PT6H',
  ];
  for (const e of eventos) {
    const l = site.lugar(e);
    const url = `${origem}/eventos/${e.slug}`;
    linhas.push(
      'BEGIN:VEVENT', `UID:${e.id}@expansaopraiagrande`, `DTSTAMP:${agora}`, `DTSTART:${utc(e.inicio)}`, `DTEND:${utc(site.fimDe(e))}`,
      `SUMMARY:${escaparICS(e.titulo)}`, `LOCATION:${escaparICS(ondeFica(l))}`,
      `DESCRIPTION:${escaparICS([textoPuro(e.descricao), url].filter(Boolean).join('\n\n'))}`, `URL:${url}`,
      `STATUS:${e.cancelado ? 'CANCELLED' : 'CONFIRMED'}`, 'END:VEVENT',
    );
  }
  linhas.push('END:VCALENDAR');
  return linhas.map(dobrar).join('\r\n') + '\r\n';
}
