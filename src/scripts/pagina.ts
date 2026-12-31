import type { Troca } from '../dominio/movimento';

type Limpar = void | (() => void);

/**
 * Executa a cada página aberta (inclusive nas trocas sem recarregar) e desfaz ao sair.
 * Com `cedo`, começa assim que a página está montada, sem esperar as fotos e as letras chegarem.
 */
export function aoAbrirPagina(iniciar: () => Limpar, cedo = false) {
  let limpar: Limpar;
  const abrir = () => { limpar = iniciar(); };
  if (cedo) abrir();
  document.addEventListener(cedo ? 'astro:after-swap' : 'astro:page-load', abrir);
  document.addEventListener('astro:before-swap', () => { limpar?.(); limpar = undefined; });
}

export const semMovimento = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Força do movimento escolhida no painel. Quem pede menos movimento no aparelho recebe sempre "parado". */
export const forca = () => (semMovimento() ? 'parado' : (document.documentElement.dataset.mov ?? 'parado')) as 'marcante' | 'discreto' | 'parado';

/** Como uma foto dá lugar à outra. Com o site parado, a troca é seca. */
export const trocaEscolhida = () => (forca() === 'parado' ? 'nenhuma' : (document.documentElement.dataset.troca ?? 'deslizar')) as Troca;

/** Mouse de verdade, que passa por cima sem tocar. */
export const comMouse = () => matchMedia('(hover: hover) and (pointer: fine)').matches;
