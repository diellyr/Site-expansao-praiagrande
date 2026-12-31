import { animar, Mola, parar } from './mola';
import { aoAbrirPagina, comMouse, forca } from './pagina';

/** Nas capas de vídeo, o círculo de tocar vai até o mouse, acompanha e depois volta para o canto dele. No celular isso é do CSS (componentes/CapaVideo.astro). */
aoAbrirPagina(() => {
  if (forca() !== 'marcante' || !comMouse()) return;
  const pagina = new AbortController();
  const { signal } = pagina;
  const passos: ((dt: number) => boolean)[] = [];
  document.querySelectorAll<HTMLElement>('.video').forEach((capa) => {
    const circulo = capa.querySelector<HTMLElement>('.video-tocar');
    if (!circulo) return;
    const x = new Mola(0, 20, 0.1);
    const y = new Mola(0, 20, 0.1);
    let mouse: { x: number; y: number } | null = null;
    const passo = (dt: number) => {
      // Medido a cada quadro: a capa pode se alargar enquanto o mouse está nela
      const c = capa.getBoundingClientRect();
      x.alvo = mouse ? mouse.x - c.left - circulo.offsetLeft - circulo.offsetWidth / 2 : 0;
      y.alvo = mouse ? mouse.y - c.top - circulo.offsetTop - circulo.offsetHeight / 2 : 0;
      const segue = [x.andar(dt), y.andar(dt)].includes(true);
      circulo.style.translate = x.x || y.x ? `${x.x.toFixed(1)}px ${y.x.toFixed(1)}px` : '';
      return segue;
    };
    passos.push(passo);
    const ir = (e: PointerEvent) => { if (e.pointerType !== 'mouse') return; mouse = { x: e.clientX, y: e.clientY }; capa.dataset.segue = ''; animar(passo); };
    const voltar = () => { mouse = null; delete capa.dataset.segue; animar(passo); };
    capa.addEventListener('pointermove', ir, { signal });
    capa.addEventListener('pointerleave', voltar, { signal });
    capa.addEventListener('click', voltar, { signal });
  });
  return () => { pagina.abort(); passos.forEach(parar); };
}, true);
