/**
 * Conta as visitas ao site, para a tela Observabilidade do painel.
 *
 * Sem cookies, sem IP e sem nada que diga quem é a pessoa: só um código aleatório por navegador e outro por visita.
 * Não conta quem pede para não ser rastreado, robôs, o computador de quem desenvolve, nem as páginas que saem sem a
 * marca data-visitas (as de quem edita o site, as prévias do painel e a entrada).
 *
 * Para conferir com um navegador automatizado: localStorage.setItem('obs-track-test', '1').
 */
import { SUPABASE_CHAVE, SUPABASE_URL } from '../config/supabase';
import { aoAbrirPagina } from './pagina';

type Tipo = 'pageview' | 'section' | 'click' | 'form_submit';
type Gaveta = 'localStorage' | 'sessionStorage';

const MEIA_HORA = 30 * 60_000;
const UM_MINUTO = 60_000;

const ler = (gaveta: Gaveta, chave: string) => { try { return window[gaveta].getItem(chave); } catch { return null; } };
const guardar = (gaveta: Gaveta, chave: string, valor: string) => { try { window[gaveta].setItem(chave, valor); } catch { /* sem armazenamento, vale só enquanto a página está aberta */ } };

/** Um código aleatório. Os celulares mais antigos não têm o randomUUID. */
const codigo = () => crypto.randomUUID?.() ?? '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) => (Number(c) ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (Number(c) / 4)))).toString(16));

const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
const agente = nav.userAgent;

function podeContar(): boolean {
  if (nav.doNotTrack === '1' || (window as { doNotTrack?: string }).doNotTrack === '1' || nav.globalPrivacyControl) return false;
  if (ler('localStorage', 'obs-track-test') === '1') return true;
  return !nav.webdriver && !/bot|crawl|spider|slurp|lighthouse|headless|externalhit/i.test(agente) && !/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
}

// ------------------------------------------------------------------ de onde vem e com que aparelho

const primeiro = (nomes: [RegExp, string][]) => nomes.find(([teste]) => teste.test(agente))?.[1] ?? 'Outro';
const ipad = /iPad/.test(agente) || (/Macintosh/.test(agente) && nav.maxTouchPoints > 1);

const aparelho = {
  device: ipad || /Tablet|Android(?!.*Mobile)/i.test(agente) ? 'tablet' : /Mobi|iPhone|iPod|Android/i.test(agente) ? 'mobile' : 'desktop',
  // Os aplicativos vêm primeiro: por dentro eles usam o Chrome ou o Safari.
  browser: primeiro([
    [/Instagram/, 'Instagram'], [/FBAN|FBAV/, 'Facebook'], [/musical_ly|BytedanceWebview|TikTok/i, 'TikTok'], [/Edg(e|A|iOS)?\//, 'Edge'], [/OPR\/|Opera/, 'Opera'],
    [/SamsungBrowser/, 'Samsung Internet'], [/Firefox|FxiOS/, 'Firefox'], [/Chrome|CriOS/, 'Chrome'], [/Safari/, 'Safari'],
  ]),
  os: ipad ? 'iPadOS' : primeiro([[/Windows/, 'Windows'], [/iPhone|iPod/, 'iOS'], [/Android/, 'Android'], [/Mac OS X|Macintosh/, 'macOS'], [/CrOS/, 'ChromeOS'], [/Linux/, 'Linux']]),
  screen_w: Math.round(screen.width),
  tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
};

function origem() {
  let referrer = '';
  try {
    const de = new URL(document.referrer);
    if (de.host !== location.host) referrer = de.hostname.replace(/^(www|m|l|lm)\./, '');
  } catch { /* veio direto, ou de um aplicativo que não diz de onde */ }
  // Dentro dos aplicativos das redes, o próprio aplicativo é a origem.
  if (!referrer && ['Instagram', 'Facebook', 'TikTok'].includes(aparelho.browser)) referrer = `${aparelho.browser.toLowerCase()}.com`;
  return { referrer, utm_source: (new URLSearchParams(location.search).get('utm_source') ?? '').slice(0, 60) };
}

// ------------------------------------------------------------------ a visita

const veioDe = origem();
let visitante = ler('localStorage', 'obs-vid') ?? '';
let visita = ler('sessionStorage', 'obs-sid') ?? '';
/** Quando a visita deu o último sinal. */
let sinal = Number(ler('sessionStorage', 'obs-sid-at')) || 0;
/** Tempo com o site à vista, somado entre as páginas. */
let visivel = Number(ler('sessionStorage', 'obs-ms')) || 0;
/** Desde quando o site está à vista. Zero com a aba escondida ou em página que não conta. */
let desde = 0;
/** Endereço da página aberta. Vazio em página que não conta. */
let pagina = '';
/** A página abriu com a aba escondida: só conta quando a pessoa olhar. */
let aContar = false;
let partes = new Set<string>();
let fila: { event: Tipo; path: string; target?: string }[] = [];
let espera = 0;

const aVista = () => document.visibilityState === 'visible';
const acabou = () => !visita || Date.now() - sinal > MEIA_HORA;

function darSinal() {
  sinal = Date.now();
  guardar('sessionStorage', 'obs-sid-at', String(sinal));
}

function somarTempo() {
  const agora = performance.now();
  // Um salto maior que o intervalo entre os sinais é o aparelho que dormiu com a página aberta.
  if (desde) visivel += Math.min(agora - desde, UM_MINUTO * 1.5);
  desde = pagina && aVista() ? agora : 0;
  guardar('sessionStorage', 'obs-ms', String(Math.round(visivel)));
}

/** Manda o que está na fila e o tempo até aqui. Sem fila, é só o sinal de que a pessoa continua no site. */
function mandar() {
  clearTimeout(espera);
  espera = 0;
  somarTempo();
  darSinal();
  const events = fila.splice(0, 30);
  fetch(`${SUPABASE_URL}/rest/v1/rpc/analytics_track`, {
    method: 'POST',
    keepalive: true,
    headers: { apikey: SUPABASE_CHAVE, 'content-type': 'application/json' },
    body: JSON.stringify({ p: { visitor: visitante, session: visita, visible_ms: Math.round(visivel), ...(events.length > 0 && { events, ...aparelho, ...veioDe }) } }),
  }).catch(() => { /* contar visitas nunca atrapalha a visita */ });
  if (fila.length) espera = window.setTimeout(mandar, 1000);
}

function registrar(event: Tipo, target?: string) {
  if (!pagina) return;
  if (!/^[0-9a-f-]{36}$/.test(visitante)) guardar('localStorage', 'obs-vid', (visitante = codigo()));
  if (acabou()) {
    guardar('sessionStorage', 'obs-sid', (visita = codigo()));
    visivel = 0;
    desde &&= performance.now();
    partes = new Set();
    // Voltou depois de um tempo para uma página que ficou aberta: a visita nova começa por ela.
    if (event !== 'pageview') fila.push({ event: 'pageview', path: pagina });
  }
  darSinal();
  fila.push({ event, path: pagina, target });
  // Espera um pouco para mandar junto o que acontece em seguida.
  espera ||= window.setTimeout(mandar, 2000);
}

// ------------------------------------------------------------------ o que conta como toque

const FORA: [RegExp, string][] = [
  [/(^|\.)(wa\.me|whatsapp\.com)$/, 'whatsapp'],
  [/(^|\.)instagram\.com$/, 'instagram'],
  [/(^|\.)(youtube\.com|youtu\.be)$/, 'youtube'],
  [/(^|\.)(waze\.com|google\.com)$/, 'mapa'],
];

/** O nome curto do que foi tocado. Links para outra página do site ficam de fora: eles já contam como página aberta. */
function toque(em: Element): string | undefined {
  const marcado = em.closest<HTMLElement>('[data-clique]');
  if (marcado) return marcado.dataset.clique;
  if (em.closest('[data-tocar]')) return document.querySelector<HTMLAudioElement>('[data-tocador] audio')?.paused ? 'musica' : undefined;
  if (em.closest('[data-video]')) return 'video';
  if (em.closest('[data-assistir], [data-filme] button')) return 'filme';
  if (em.closest('[data-album] [data-foto]')) return 'foto';
  const link = em.closest('a');
  if (!(link instanceof HTMLAnchorElement) || !link.href) return undefined;
  if (link.protocol === 'mailto:') return 'email';
  if (link.protocol === 'tel:') return 'telefone';
  if (link.protocol === 'webcal:' || link.pathname.endsWith('.ics') || link.hostname === 'calendar.google.com') return 'calendario';
  if (link.hostname === location.hostname) return link.hasAttribute('download') ? 'arquivo' : undefined;
  return FORA.find(([teste]) => teste.test(link.hostname))?.[1] ?? 'outro-site';
}

// ------------------------------------------------------------------ ligar

const endereco = () => { try { return decodeURI(location.pathname).replace(/\/$/, '') || '/'; } catch { return location.pathname; } };

if (podeContar()) {
  aoAbrirPagina(() => {
    somarTempo();
    const marca = document.querySelector<HTMLElement>('[data-visitas]');
    pagina = marca ? marca.dataset.visitas || endereco() : '';
    desde = pagina && aVista() ? performance.now() : 0;
    aContar = !aVista();
    if (!pagina || aContar) return undefined;
    return abrir();
  });

  document.addEventListener('visibilitychange', () => {
    if (!aVista()) { if (desde || fila.length) mandar(); return; }
    if (!pagina) return;
    desde = performance.now();
    if (aContar) { aContar = false; abrir(); } else if (acabou()) registrar('pageview');
  });
  // Nem todo navegador avisa que a aba sumiu quando a página é fechada.
  addEventListener('pagehide', () => { if (desde || fila.length) { mandar(); desde = 0; } });

  setInterval(() => {
    if (!desde) return;
    if (acabou()) registrar('pageview'); else mandar();
  }, UM_MINUTO);

  document.addEventListener('click', (e) => {
    const alvo = toque(e.target as Element);
    if (alvo) registrar('click', alvo);
  }, { capture: true });
  document.addEventListener('obs:conversion', (e) => registrar('form_submit', (e as CustomEvent<{ target: string }>).detail.target));
}

/** Conta a página e acompanha até onde a pessoa desce na página inicial. */
function abrir(): () => void {
  registrar('pageview');
  const olheiro = new IntersectionObserver((mudancas) => {
    for (const m of mudancas) {
      // Vale com um terço da parte à mostra. Nas mais altas que a tela, quando ela toma quase metade da tela.
      if (!m.isIntersecting || (m.intersectionRatio < 0.3 && m.intersectionRect.height < innerHeight * 0.4)) continue;
      olheiro.unobserve(m.target);
      const nome = (m.target as HTMLElement).dataset.secao!;
      if (partes.has(nome)) continue;
      registrar('section', nome);
      partes.add(nome);
    }
  }, { threshold: [0, 0.02, 0.05, 0.1, 0.2, 0.3] });
  document.querySelectorAll('[data-secao]').forEach((parte) => olheiro.observe(parte));
  return () => olheiro.disconnect();
}
