// [frente, verso] de cada papel
const CORES = [['#ffca34', '#dd9f00'], ['#ef3e42', '#b01c22'], ['#2f80ed', '#1a55a8'], ['#19b37a', '#0c7a50'], ['#ff5fa2', '#c92b70'], ['#8b5cf6', '#5b2fc8'], ['#ffffff', '#d2d2cb']];
const DURACAO = 5; // segundos: o limite para um movimento que começa sozinho (WCAG 2.2.2)

const entre = (a: number, b: number) => a + Math.random() * (b - a);

/**
 * Confetes que saltam de vários pontos da tela, por cima de tudo, e vão caindo.
 * Somem sozinhos e não atrapalham o toque nem o clique. Devolve como parar antes da hora.
 */
export function soltarConfetes(): () => void {
  const tela = document.createElement('canvas');
  const c = tela.getContext('2d');
  if (!c) return () => {};
  tela.dataset.confetes = '';
  tela.setAttribute('aria-hidden', 'true');
  tela.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:90;pointer-events:none';
  document.body.append(tela);

  let L = 1;
  let A = 1;
  let escala = 1;
  const medir = () => {
    L = tela.clientWidth; A = tela.clientHeight;
    escala = Math.min(devicePixelRatio || 1, 2, Math.sqrt(8e6 / (L * A)));
    tela.width = Math.round(L * escala); tela.height = Math.round(A * escala);
  };
  medir();

  // Dois terços saltam em estouros espalhados pela tela, um depois do outro. O resto chove de cima, para a queda durar.
  const quantos = Math.round(Math.min(520, Math.max(230, (L * A) / 2700)));
  const pontos = Math.max(6, Math.round(L / 160));
  const estouros = Array.from({ length: pontos }, (_, i) => ({ x: ((i + entre(0.15, 0.85)) / pontos) * L, y: entre(0.3, 0.85) * A }))
    .sort(() => Math.random() - 0.5)
    .map((e, i) => ({ ...e, hora: i * (1.1 / pontos) }));
  const medio = L < 700 ? 0.8 : 1;

  const papeis = Array.from({ length: quantos }, (_, i) => {
    const chuva = i % 3 === 2;
    const de = estouros[i % pontos];
    const direcao = entre(0, Math.PI * 2);
    const forca = entre(0.2, 1) * Math.min(L, A) * 1.15;
    const largo = entre(9, 17) * medio;
    return {
      hora: chuva ? entre(0.1, 2.2) : de.hora + entre(0, 0.08),
      x: chuva ? entre(0, L) : de.x,
      y: chuva ? -20 : de.y,
      vx: chuva ? entre(-30, 30) : Math.cos(direcao) * forca,
      vy: chuva ? entre(80, 200) : Math.sin(direcao) * forca - A * entre(0.55, 1.15),
      queda: A * entre(0.2, 0.36), // velocidade final, em proporção à tela: chega embaixo a tempo em qualquer altura
      forma: i % 11 === 0 ? 'fita' : i % 4 === 0 ? 'bola' : 'papel',
      largo, alto: largo * entre(0.42, 0.75),
      cor: CORES[i % CORES.length],
      giro: entre(0, 6.3), giraA: entre(-5, 5),
      vira: entre(0, 6.3), viraA: entre(4, 11),
      balanco: entre(18, 60), ritmo: entre(1.6, 3.6), fase: entre(0, 6.3),
    };
  });

  let quadro = 0;
  let antes = 0;
  let t = 0;
  const parar = () => { cancelAnimationFrame(quadro); tela.remove(); };
  const desenhar = (agora: number) => {
    const dt = antes ? Math.min(0.034, (agora - antes) / 1000) : 0;
    antes = agora;
    t += dt;
    if (t >= DURACAO) { parar(); return; }
    if (tela.clientWidth !== L || tela.clientHeight !== A) medir();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, tela.width, tela.height);
    c.globalAlpha = Math.min(1, (DURACAO - t) / 0.8);
    const freio = Math.exp(-2.7 * dt);
    for (const p of papeis) {
      if (t < p.hora || p.y > A + 30) continue;
      p.vx *= freio;
      p.vy = p.queda + (p.vy - p.queda) * freio;
      p.x += (p.vx + Math.sin(t * p.ritmo + p.fase) * p.balanco) * dt;
      p.y += p.vy * dt;
      p.giro += p.giraA * dt;
      p.vira += p.viraA * dt;
      const cos = Math.cos(p.giro) * escala;
      const sen = Math.sin(p.giro) * escala;
      const vira = Math.cos(p.vira);
      c.setTransform(cos, sen, -sen * vira, cos * vira, p.x * escala, p.y * escala);
      const cor = p.cor[vira > 0 ? 0 : 1];
      if (p.forma === 'fita') {
        c.strokeStyle = cor;
        c.lineWidth = 3;
        c.beginPath();
        c.moveTo(-14, 0);
        c.bezierCurveTo(-7, -11, 0, 11, 7, 0);
        c.quadraticCurveTo(10, -6, 14, -2);
        c.stroke();
      } else if (p.forma === 'bola') {
        c.fillStyle = cor;
        c.beginPath();
        c.arc(0, 0, p.largo * 0.42, 0, 6.3);
        c.fill();
      } else {
        c.fillStyle = cor;
        c.fillRect(-p.largo / 2, -p.alto / 2, p.largo, p.alto);
      }
    }
    quadro = requestAnimationFrame(desenhar);
  };
  quadro = requestAnimationFrame(desenhar);
  return parar;
}
