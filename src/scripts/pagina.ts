type Limpar = void | (() => void);

/** Executa a cada página aberta (inclusive nas trocas sem recarregar) e desfaz ao sair. */
export function aoAbrirPagina(iniciar: () => Limpar) {
  let limpar: Limpar;
  document.addEventListener('astro:page-load', () => { limpar = iniciar(); });
  document.addEventListener('astro:before-swap', () => { limpar?.(); limpar = undefined; });
}

export const semMovimento = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
