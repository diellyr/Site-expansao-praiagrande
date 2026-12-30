/**
 * A resposta ao dedo: o que foi tocado recebe data-toque, e cada componente muda de cor, anda ou afunda por causa dele.
 * O :active do navegador não basta: no iPhone ele depende de um truque e, no Android, some num toque rápido antes de ser visto.
 */
let tocado: Element | null = null;
let relogio = 0;

const marcar = () => tocado?.setAttribute('data-toque', '');
const soltar = () => {
  clearTimeout(relogio);
  tocado?.removeAttribute('data-toque');
  tocado = null;
};

document.addEventListener('pointerdown', (e) => {
  soltar();
  if (e.pointerType === 'mouse') return;
  tocado = (e.target as Element).closest('a, button, label');
  // Quando o dedo encosta só para rolar, o navegador cancela o toque antes deste instante e nada pisca
  relogio = window.setTimeout(marcar, 70);
}, { passive: true });
document.addEventListener('pointercancel', soltar);
document.addEventListener('pointerup', () => {
  clearTimeout(relogio);
  marcar();
  relogio = window.setTimeout(soltar, 250);
});

// O link que leva a outra página continua marcado até ela aparecer
document.addEventListener('astro:before-preparation', () => clearTimeout(relogio));
document.addEventListener('astro:after-swap', soltar);
