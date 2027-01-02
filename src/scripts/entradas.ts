import type { TransitionBeforeSwapEvent } from 'astro:transitions/client';
import { aoAbrirPagina, forca } from './pagina';

/**
 * O que está marcado com data-entra espera transparente e aparece quando a rolagem chega nele, uma vez só.
 * Este arquivo só diz a hora. O desenho de cada entrada fica em estilos/movimento.css.
 */
const raiz = document.documentElement;
const MARCADOS = '[data-entra]:not([data-entrou])';
/** Numa leva grande, os últimos não ficam esperando a fila inteira. */
const FILA = 6;
/** Duração das entradas e intervalo entre elas, como em estilos/movimento.css. */
const RITMO = { marcante: [1, 85], discreto: [0.72, 50], parado: [0, 0] };

/** Quantas telas por segundo a rolagem está andando. */
let pressa = 0;
let antes = { y: scrollY, t: performance.now() };
addEventListener('scroll', () => {
  const agora = { y: scrollY, t: performance.now() };
  if (agora.t - antes.t < 8) return;
  pressa = 0.5 * pressa + (0.5 * Math.abs(agora.y - antes.y) * 1000) / ((agora.t - antes.t) * innerHeight);
  antes = agora;
}, { passive: true });
/** O mesmo, agora: a página que parou há um instante não está andando. */
export const correndo = () => (performance.now() - antes.t > 200 ? 0 : pressa);
/** Quem rola depressa não espera: a entrada encurta até um terço. Com a página parada, ela tem o tempo inteiro. */
const encurtar = () => Math.min(1, Math.max(0.34, 1.35 - 0.45 * correndo()));

// O <head> devolve a página inteira à vista se este arquivo não chegar em 3 segundos (layouts/Base.astro)
clearTimeout((window as Window & { semScript?: number }).semScript);

/** Separa o título nas linhas em que ele aparece, para cada uma subir por sua vez. Depois devolve o texto como era. */
function emLinhas(titulo: HTMLElement) {
  const no = titulo.firstChild;
  if (titulo.childNodes.length !== 1 || !(no instanceof Text)) return;
  const texto = no.data;
  const faixa = document.createRange();
  const linhas: string[] = [];
  let topo = -Infinity;
  for (const p of texto.matchAll(/\S+/g)) {
    faixa.setStart(no, p.index);
    faixa.setEnd(no, p.index + p[0].length);
    const caixas = faixa.getClientRects();
    // Palavra partida em duas linhas (título comprido em tela estreita): o título sobe inteiro
    if (caixas.length !== 1) return;
    if (Math.abs(caixas[0].top - topo) > caixas[0].height / 2) { linhas.push(''); topo = caixas[0].top; }
    linhas[linhas.length - 1] += `${p[0]} `;
  }
  if (linhas.length < 2) return;
  titulo.replaceChildren(...linhas.map((linha, i) => {
    const s = document.createElement('span');
    s.className = 'linha-que-sobe';
    s.style.setProperty('--linha-n', String(i));
    s.textContent = linha;
    return s;
  }));
  titulo.dataset.emLinhas = '';
  const ultima = titulo.lastElementChild!;
  // Fica como quem já entrou. Sem isso, o texto devolvido subiria outra vez, inteiro.
  ultima.addEventListener('animationend', () => { titulo.textContent = texto; titulo.dataset.entrou = 'antes'; delete titulo.dataset.emLinhas; }, { once: true });
}

/** Rostos lado a lado: entram da esquerda para a direita, só os que cabem na tela. */
function emFila(fila: HTMLElement) {
  const aVista = [...fila.children].filter((x) => { const r = x.getBoundingClientRect(); return r.right > 0 && r.left < innerWidth; });
  aVista.forEach((x, i) => (x as HTMLElement).style.setProperty('--n', String(i)));
}

/** A legenda (data-junto) entra na mesma vez da foto que vem antes dela. */
const vezDaFoto = (el: HTMLElement) => (el.dataset.junto === undefined ? undefined : Number((el.previousElementSibling as HTMLElement | null)?.style.getPropertyValue('--vez')) || 0);

function entrar(el: HTMLElement, vez: number) {
  el.style.setProperty('--vez', String(Math.min(vez, FILA)));
  const quanto = encurtar();
  if (quanto < 1) {
    const [tempo, passo] = RITMO[forca()];
    el.style.setProperty('--tempo', (tempo * quanto).toFixed(2));
    el.style.setProperty('--passo', `${Math.round(passo * quanto)}ms`);
  }
  if (el.dataset.entra === 'titulo') emLinhas(el);
  if (el.dataset.entra === 'fila') emFila(el);
  el.dataset.entrou = 'agora';
}

aoAbrirPagina(() => {
  // A página nova não herda a pressa da anterior
  pressa = 0;
  antes = { y: scrollY, t: performance.now() };
  if (raiz.dataset.anima === undefined) return;
  // Para cima não há limite: quem já ficou para trás (um link para o meio da página, por exemplo) aparece sem animar
  const olho = new IntersectionObserver((vistos) => {
    let vez = 0;
    for (const v of vistos) {
      if (!v.isIntersecting) continue;
      const el = v.target as HTMLElement;
      olho.unobserve(el);
      if (el.dataset.entrou !== undefined) continue;
      if (v.boundingClientRect.bottom < 0) el.dataset.entrou = 'antes';
      else entrar(el, vezDaFoto(el) ?? vez++);
    }
  }, { rootMargin: '100000% 0px -7% 0px' });
  document.querySelectorAll(MARCADOS).forEach((el) => olho.observe(el));
  // Quem navega pelo teclado nunca para em cima de algo que ainda não apareceu
  const focar = (e: FocusEvent) => {
    for (let el = (e.target as Element).closest<HTMLElement>(MARCADOS); el; el = el.parentElement?.closest<HTMLElement>(MARCADOS) ?? null) el.dataset.entrou = 'antes';
  };
  document.addEventListener('focusin', focar);
  return () => { olho.disconnect(); document.removeEventListener('focusin', focar); };
}, true);

// A página seguinte já nasce sabendo se vai animar. Em "voltar", a pessoa reencontra a página como deixou.
document.addEventListener('astro:before-swap', (e) => {
  const { newDocument, navigationType } = e as TransitionBeforeSwapEvent;
  if (navigationType !== 'traverse' && forca() !== 'parado' && newDocument.documentElement.dataset.mov !== 'parado') newDocument.documentElement.dataset.anima = '';
});
