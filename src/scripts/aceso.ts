import { aoAbrirPagina, semMovimento } from './pagina';

/**
 * No computador, o mouse acende o que está embaixo dele: a foto aproxima, a seta anda, a linha dourada cresce.
 * No celular não há mouse, e quem faz esse papel é a rolagem: o que chega ao meio da tela recebe data-aceso,
 * e cada componente desenha para ele o mesmo efeito que desenha para o mouse.
 */
const SEM_MOUSE = '(hover: none), (pointer: coarse)';

// Linhas de lista e cartões: acende só o que passa pela altura dos olhos. Lado a lado, acendem juntos.
// As fotos da galeria têm um cuidado próprio, em scripts/galeria.ts: ali cada uma tem a sua vez.
const UM_POR_VEZ = '.agenda-linha, .estudos a, .igrejas-lista a, .marcas a, .lista a, .deps a, .outros a, .vizinhas a, .retrato, .video:not(.galeria .video), .repertorio button';
// Botões e links soltos são baixos demais para isso: ficam acesos enquanto estão na parte central da tela.
const SOLTOS = 'a.botao, a.siga, button.siga, .proximo-ir, .rodape-marca';

aoAbrirPagina(() => {
  if (semMovimento() || !matchMedia(SEM_MOUSE).matches) return;
  const olhar = (quem: string, rootMargin: string) => {
    const olho = new IntersectionObserver((vistos) => vistos.forEach((v) => {
      v.target.toggleAttribute('data-aceso', v.isIntersecting);
      v.target.dispatchEvent(new CustomEvent('aceso', { detail: v.isIntersecting }));
    }), { rootMargin });
    document.querySelectorAll(quem).forEach((el) => olho.observe(el));
    return olho;
  };
  const olhos = [olhar(UM_POR_VEZ, '-45% 0px -55%'), olhar(SOLTOS, '-18% 0px -18%')];
  return () => olhos.forEach((o) => o.disconnect());
});
