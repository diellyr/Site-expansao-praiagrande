import type { TransitionBeforePreparationEvent, TransitionBeforeSwapEvent } from 'astro:transitions/client';
import { forca } from './pagina';

/**
 * O que existe nas duas páginas atravessa de uma para a outra em vez de sumir e aparecer de novo: a fachada da congregação e
 * a marca do departamento. Os dois lados levam o mesmo data-par. Vai um par por vez, só o que está na tela.
 */
let chave = '';
let levado: HTMLElement | SVGElement | null = null;

const pares = (doc: Document | Element) => [...doc.querySelectorAll<HTMLElement>('[data-par]')];
/** Numa marca, o que viaja é o desenho, e não a caixa em volta dele. */
const corpo = (el: HTMLElement) => (el.dataset.par!.startsWith('logo-') ? el.querySelector<SVGElement>('svg, img') ?? el : el);
const aVista = (el: Element) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth; };
const nomear = (el: HTMLElement | SVGElement) => { el.style.setProperty('view-transition-name', 'par'); levado = el; };
const esquecer = () => { levado?.style.removeProperty('view-transition-name'); levado = null; };

document.addEventListener('astro:before-preparation', (e) => {
  const troca = e as TransitionBeforePreparationEvent;
  chave = '';
  esquecer();
  if (forca() === 'parado') return;
  const carregar = troca.loader;
  troca.loader = async () => {
    await carregar();
    if (troca.defaultPrevented || troca.signal.aborted) return;
    const la = new Set(pares(troca.newDocument).map((el) => el.dataset.par));
    const candidatos = pares(document).filter((el) => la.has(el.dataset.par) && aVista(corpo(el)));
    const tocado = troca.sourceElement?.closest('a');
    const par = candidatos.find((el) => tocado && (el.contains(tocado) || tocado.contains(el))) ?? (candidatos.length === 1 ? candidatos[0] : undefined);
    if (!par) return;
    chave = par.dataset.par!;
    nomear(corpo(par));
  };
});

document.addEventListener('astro:before-swap', (e) => {
  (e as TransitionBeforeSwapEvent).viewTransition?.finished?.finally(esquecer).catch(() => {});
});

document.addEventListener('astro:after-swap', () => {
  if (!chave) return;
  const destino = pares(document).find((el) => el.dataset.par === chave && aVista(corpo(el)));
  chave = '';
  if (!destino) return;
  // Quem chega voando não entra de novo pela animação da página
  for (const el of [destino, destino.closest<HTMLElement>('[data-entra]')]) if (el) el.dataset.entrou = 'antes';
  nomear(corpo(destino));
});
