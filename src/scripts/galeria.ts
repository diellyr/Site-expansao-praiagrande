import { animar, Mola, parar } from './mola';
import { aoAbrirPagina, comMouse, forca, semMovimento, trocaEscolhida } from './pagina';
import { comODedo, Palco } from './palco';
import { Rastro } from './rastro';

/**
 * O movimento das galerias de fotos e de vídeos. O mesmo efeito existe no computador e no celular; muda só quem comanda:
 * no computador é o mouse; no celular, a rolagem, que faz cada foto da linha ter a sua vez ao passar pela altura dos olhos.
 */
type Desfazer = () => void;
const LEITURA = 0.45;

const soma = (l: number[]) => l.reduce((a, b) => a + b, 0);

/** Fica de olho se a galeria está na tela, para nada trabalhar à toa longe dela. */
function quandoAVista(g: Element, avisar: (sim: boolean) => void): Desfazer {
  const olho = new IntersectionObserver((v) => avisar(v[v.length - 1].isIntersecting));
  olho.observe(g);
  return () => olho.disconnect();
}

/** O círculo dourado "ampliar". No computador acompanha o mouse; no celular vai para o canto da foto da vez. */
class Circulo {
  private x = new Mola(0, 26, 0.1);
  private y = new Mola(0, 26, 0.1);
  private naTela = false;
  private aqui = false;
  constructor(private readonly el: HTMLElement, private readonly caixa: HTMLElement) {}

  /** `naTela`: a posição é a do mouse na tela. Sem isso, é um lugar dentro da galeria, que rola junto com ela. */
  ir(x: number, y: number, naTela: boolean) {
    if (!this.aqui || naTela !== this.naTela) { this.naTela = naTela; this.x.parar(x); this.y.parar(y); }
    this.x.alvo = x; this.y.alvo = y;
    this.aqui = true;
    this.el.dataset.aqui = '';
    animar(this.passo);
  }
  sair() { this.aqui = false; delete this.el.dataset.aqui; }
  apertar(sim: boolean) { this.el.toggleAttribute('data-apertado', sim); }
  readonly pintar = () => {
    if (!this.aqui) return;
    let { x } = this.x;
    let { x: y } = this.y;
    if (this.naTela) { const r = this.caixa.getBoundingClientRect(); x += this.caixa.scrollLeft - r.left; y -= r.top; }
    // translate, e não transform: assim o círculo cresce e some no lugar, em vez de escorregar para o canto da galeria
    this.el.style.translate = `${x.toFixed(1)}px ${y.toFixed(1)}px`;
  };
  private readonly passo = (dt: number) => { const a = this.x.andar(dt); const b = this.y.andar(dt); this.pintar(); return a || b; };
  desfazer() { parar(this.passo); }
}

/** Liga o círculo ao mouse sobre os itens da galeria. */
function circuloNoMouse(circulo: Circulo, caixa: HTMLElement, signal: AbortSignal) {
  const sobre = (e: PointerEvent) => e.pointerType === 'mouse' && (e.target as Element).closest('[data-foto]');
  caixa.addEventListener('pointermove', (e) => { if (sobre(e)) circulo.ir(e.clientX, e.clientY, true); else if (e.pointerType === 'mouse') circulo.sair(); }, { signal });
  caixa.addEventListener('pointerleave', () => circulo.sair(), { signal });
  caixa.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse') circulo.apertar(true); }, { signal });
  addEventListener('pointerup', () => circulo.apertar(false), { signal });
  addEventListener('scroll', circulo.pintar, { passive: true, signal });
}

// ---------------------------------------------------------------- fotos em linhas: mosaico, destaque, quadrados, retratos, editorial

interface Linha { itens: HTMLElement[]; partes: number[]; abertura: Mola[]; topo: number; altura: number; passo: (dt: number) => boolean }

/** Parte da linha que o item apontado passa a ocupar nas linhas em destaque, com 2, 3 e 4 itens. */
const ABRE = { marcante: [1, 1, 0.68, 0.54, 0.47], discreto: [1, 1, 0.64, 0.49, 0.42] };
/** No mosaico, quanto a foto apontada cresce. */
const CRESCE = { marcante: 1.3, discreto: 1.12 };

function emLinhas(g: HTMLElement): Desfazer | undefined {
  const caixa = g.querySelector<HTMLElement>('[data-itens]')!;
  const itens = [...caixa.querySelectorAll<HTMLElement>('[data-item]')];
  const f = forca();
  if (f === 'parado' || !itens.length) return undefined;
  const emDestaque = g.dataset.modo === 'linhas';
  const alarga = emDestaque || g.dataset.modo === 'mosaico';
  const { signal, desligar } = controle();
  const mouse = comMouse();
  const marca = caixa.querySelector<HTMLElement>('[data-ampliar]');
  const circulo = f === 'marcante' && marca ? new Circulo(marca, caixa) : undefined;
  let linhas: Linha[] = [];
  let daVez: { linha: Linha; j: number } | null = null;

  /** Descobre as linhas como estão na tela. Refaz quando a largura muda. */
  const montar = () => {
    apontar(null);
    linhas.forEach((l) => parar(l.passo));
    itens.forEach((el) => el.style.removeProperty('--f'));
    linhas = [];
    for (const el of itens) {
      let l = linhas[linhas.length - 1];
      if (!l || Math.abs(l.topo - el.offsetTop) > 2) {
        const nova: Linha = { itens: [], partes: [], abertura: [], topo: el.offsetTop, altura: el.offsetHeight, passo: (dt) => andar(nova, dt) };
        linhas.push(l = nova);
      }
      l.itens.push(el);
      l.partes.push(alarga ? Number(getComputedStyle(el).getPropertyValue('--parte')) || 1 : 1);
      l.abertura.push(new Mola(1, 11, 0.0006));
      l.altura = Math.min(l.altura, el.offsetHeight);
    }
  };

  const andar = (l: Linha, dt: number) => {
    const segue = l.abertura.map((m) => m.andar(dt)).includes(true);
    // Uma mola encaixa no fim um instante antes das outras. Sem fechar a conta, a soma passa da largura por um fio e a última foto cai para a linha de baixo.
    const acerto = soma(l.partes) / soma(l.partes.map((p, i) => p * l.abertura[i].x));
    l.itens.forEach((el, i) => {
      const aberta = l.abertura[i].x * acerto;
      if (aberta === 1) el.style.removeProperty('--f'); else el.style.setProperty('--f', aberta.toFixed(5));
    });
    if (daVez?.linha === l) noCanto();
    return segue;
  };

  /** O que um ganha de largura os outros da linha perdem: a soma e a altura não mudam, e a página não se mexe. */
  const alargar = (l: Linha, j: number) => {
    if (!alarga || l.itens.length < 2) return;
    const total = soma(l.partes);
    const p = l.partes[j];
    const nova = j < 0 ? 0 : Math.max(p, emDestaque ? ABRE[f][l.itens.length] * total : Math.min(p * CRESCE[f], total * 0.8));
    l.abertura.forEach((m, i) => { m.alvo = j < 0 ? 1 : i === j ? nova / p : (total - nova) / (total - p); });
    animar(l.passo);
  };

  const noCanto = () => {
    if (mouse || !daVez || !circulo) return;
    const el = daVez.linha.itens[daVez.j];
    if (el.dataset.foto) circulo.ir(el.offsetLeft + el.offsetWidth - 32, el.offsetTop + el.offsetHeight - 32, false);
  };

  function apontar(quem: { linha: Linha; j: number } | null) {
    if (quem?.linha === daVez?.linha && quem?.j === daVez?.j) return;
    daVez?.linha.itens.forEach((el) => { delete el.dataset.aceso; delete el.dataset.atras; });
    if (daVez && daVez.linha !== quem?.linha) alargar(daVez.linha, -1);
    daVez = quem;
    if (!quem) { if (!mouse) circulo?.sair(); return; }
    const { linha, j } = quem;
    linha.itens.forEach((el, i) => { if (i !== j) el.dataset.atras = ''; else if (!mouse) el.dataset.aceso = ''; });
    alargar(linha, j);
    noCanto();
  }

  const doItem = (alvo: EventTarget | null) => {
    const el = (alvo as Element | null)?.closest<HTMLElement>('[data-item]');
    const linha = el && linhas.find((l) => l.itens.includes(el));
    return linha ? { linha, j: linha.itens.indexOf(el) } : null;
  };

  if (mouse) {
    caixa.addEventListener('pointerover', (e) => { if (e.pointerType === 'mouse') { const q = doItem(e.target); if (q) apontar(q); } }, { signal });
    caixa.addEventListener('pointerleave', () => apontar(null), { signal });
    if (circulo) circuloNoMouse(circulo, caixa, signal);
  }
  caixa.addEventListener('focusin', (e) => { if ((e.target as Element).matches(':focus-visible')) apontar(doItem(e.target)); }, { signal });
  caixa.addEventListener('focusout', () => apontar(null), { signal });

  // No celular, cada foto da linha tem a sua vez enquanto a linha passa pela altura dos olhos
  let aVista = false;
  let pedido = 0;
  const naAltura = () => {
    pedido = 0;
    const y = innerHeight * LEITURA - caixa.getBoundingClientRect().top;
    const linha = linhas.findLast((l) => y >= l.topo && y < l.topo + l.altura);
    apontar(linha ? { linha, j: Math.min(linha.itens.length - 1, Math.floor(((y - linha.topo) / linha.altura) * linha.itens.length)) } : null);
  };
  const pedir = () => { if (aVista && !pedido) pedido = requestAnimationFrame(naAltura); };
  const cego = mouse ? undefined : quandoAVista(caixa, (sim) => { aVista = sim; pedir(); });
  if (!mouse) addEventListener('scroll', pedir, { passive: true, signal });

  let largura = 0;
  const regua = new ResizeObserver(() => { if (caixa.clientWidth !== largura) { largura = caixa.clientWidth; montar(); pedir(); } });
  regua.observe(caixa);
  return () => { desligar(); regua.disconnect(); cego?.(); cancelAnimationFrame(pedido); linhas.forEach((l) => parar(l.passo)); circulo?.desfazer(); };
}

// ---------------------------------------------------------------- faixa que corre de lado

function emFaixa(g: HTMLElement): Desfazer {
  const caixa = g.querySelector<HTMLElement>('[data-itens]')!;
  const itens = [...caixa.querySelectorAll<HTMLElement>('[data-item]')];
  const { signal, desligar } = controle();
  const f = forca();
  const mouse = comMouse();
  const marca = caixa.querySelector<HTMLElement>('[data-ampliar]');
  const circulo = f === 'marcante' && marca ? new Circulo(marca, caixa) : undefined;
  const suave: ScrollBehavior = semMovimento() ? 'instant' : 'smooth';
  let aVista = false;
  let pedido = 0;
  let doMeio: HTMLElement | null = null;
  const olhar = () => {
    pedido = 0;
    const cabe = caixa.scrollWidth - caixa.clientWidth;
    g.style.setProperty('--ate', (caixa.scrollWidth ? (caixa.scrollLeft + caixa.clientWidth) / caixa.scrollWidth : 1).toFixed(4));
    g.toggleAttribute('data-cabe', cabe < 2);
    if (mouse || f === 'parado') return;
    // Só quando a faixa passa pela parte central da tela; ali, é a foto do meio que acende
    const r = caixa.getBoundingClientRect();
    const naVez = r.top < innerHeight * 0.72 && r.bottom > innerHeight * 0.28;
    const meio = caixa.scrollLeft + caixa.clientWidth / 2;
    const novo = naVez ? itens.reduce((a, b) => (Math.abs(b.offsetLeft + b.offsetWidth / 2 - meio) < Math.abs(a.offsetLeft + a.offsetWidth / 2 - meio) ? b : a)) : null;
    if (novo === doMeio) return;
    doMeio?.removeAttribute('data-aceso');
    novo?.setAttribute('data-aceso', '');
    doMeio = novo;
    if (novo?.dataset.foto) circulo?.ir(novo.offsetLeft + novo.offsetWidth - 34, novo.offsetTop + novo.offsetHeight - 34, false);
    else circulo?.sair();
  };
  const pedir = () => { if (aVista && !pedido) pedido = requestAnimationFrame(olhar); };
  const cego = quandoAVista(g, (sim) => { aVista = sim; pedir(); });
  caixa.addEventListener('scroll', pedir, { passive: true, signal });
  addEventListener('scroll', pedir, { passive: true, signal });
  const regua = new ResizeObserver(() => { doMeio = null; olhar(); });
  regua.observe(caixa);
  if (mouse && circulo) circuloNoMouse(circulo, caixa, signal);

  // Com o mouse, a faixa também se arrasta: solta, segue com o embalo da mão e assenta na foto mais próxima
  const embalo = new Mola(0, 7, 0.3);
  const assentar = (dt: number) => { const segue = embalo.andar(dt); caixa.scrollLeft = embalo.x; if (!segue) delete g.dataset.puxando; return segue; };
  const largar = () => { parar(assentar); delete g.dataset.puxando; };
  const soltar = (v: number) => {
    const fim = caixa.scrollWidth - caixa.clientWidth;
    const aoCentro = getComputedStyle(itens[0]).scrollSnapAlign === 'center';
    const lugares = itens.map((el) => Math.max(0, Math.min(fim, aoCentro ? el.offsetLeft - (caixa.clientWidth - el.offsetWidth) / 2 : el.offsetLeft - itens[0].offsetLeft)));
    const agora = caixa.scrollLeft;
    const ate = agora - v * 320;
    // Um puxão rápido, mesmo curto, sempre passa para a foto seguinte
    const adiante = Math.abs(v) > 0.3 ? lugares.filter((l) => (v < 0 ? l > agora + 1 : l < agora - 1)) : [];
    embalo.parar(agora);
    embalo.v = -v * 1000;
    embalo.alvo = (adiante.length ? adiante : lugares).reduce((a, b) => (Math.abs(b - ate) < Math.abs(a - ate) ? b : a));
    if (semMovimento()) embalo.parar(embalo.alvo);
    animar(assentar);
  };
  caixa.addEventListener('wheel', largar, { passive: true, signal });

  g.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLElement>('[data-anda]');
    if (!b) return;
    largar();
    const passo = Number(b.dataset.anda);
    const fim = caixa.scrollWidth - caixa.clientWidth;
    // Chegando a uma ponta, o botão leva à outra
    if (passo > 0 ? caixa.scrollLeft >= fim - 4 : caixa.scrollLeft <= 4) caixa.scrollTo({ left: passo > 0 ? 0 : fim, behavior: suave });
    else caixa.scrollBy({ left: passo * caixa.clientWidth * 0.7, behavior: suave });
  }, { signal });

  let x0 = 0;
  let s0 = 0;
  const rastro = new Rastro();
  let quem = -1;
  let puxou = false;
  caixa.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse' || e.button) return; parar(assentar); quem = e.pointerId; x0 = e.clientX; s0 = caixa.scrollLeft; puxou = false; rastro.comecar(e); }, { signal });
  addEventListener('pointermove', (e) => {
    if (e.pointerId !== quem) return;
    if (!puxou) { if (Math.abs(e.clientX - x0) < 6) return; puxou = true; g.dataset.puxando = ''; caixa.setPointerCapture(quem); }
    rastro.seguir(e);
    caixa.scrollLeft = s0 - (e.clientX - x0);
    circulo?.ir(e.clientX, e.clientY, true);
  }, { signal });
  const solta = (e: PointerEvent) => {
    if (e.pointerId !== quem) return;
    quem = -1;
    if (g.dataset.puxando !== undefined) soltar(rastro.soltar(e).x);
  };
  addEventListener('pointerup', solta, { signal });
  addEventListener('pointercancel', solta, { signal });
  caixa.addEventListener('click', (e) => { if (puxou) { e.preventDefault(); e.stopPropagation(); puxou = false; } }, { signal, capture: true });
  caixa.addEventListener('dragstart', (e) => e.preventDefault(), { signal });

  // A foto ampliada pede para a faixa mostrar a que está sendo vista (componentes/Visor.astro)
  caixa.addEventListener('trazer', (e) => { largar(); const el = itens[(e as CustomEvent<number>).detail]; caixa.scrollTo({ left: el.offsetLeft - (caixa.clientWidth - el.offsetWidth) / 2, behavior: 'instant' }); }, { signal });
  g.dataset.ligada = '';
  return () => { desligar(); regua.disconnect(); cego(); cancelAnimationFrame(pedido); parar(assentar); circulo?.desfazer(); };
}

// ---------------------------------------------------------------- uma por vez: carrossel e destaque

const CADA = 6000;

function umPorVez(g: HTMLElement): Desfazer | undefined {
  const quadro = g.querySelector<HTMLElement>('[data-itens]')!;
  const laminas = [...quadro.querySelectorAll<HTMLElement>('[data-item]')];
  if (laminas.length < 2) return undefined;
  const { signal, desligar } = controle();
  const conta = g.querySelector('[data-conta]');
  const minis = [...g.querySelectorAll<HTMLElement>('[data-ir]')];
  const trilhoDeMinis = g.querySelector<HTMLElement>('[data-miniaturas]');
  const botoes = laminas.map((l) => l.firstElementChild as HTMLElement);
  const f = forca();
  const mouse = comMouse();
  const marca = quadro.querySelector<HTMLElement>('[data-ampliar]');
  const circulo = f === 'marcante' && marca ? new Circulo(marca, quadro) : undefined;
  g.dataset.ligada = '';

  const aoMudar = (i: number) => {
    if (conta) conta.textContent = String(i + 1);
    g.style.setProperty('--ate', ((i + 1) / laminas.length).toFixed(4));
    minis.forEach((m, k) => { if (k === i) m.setAttribute('aria-current', 'true'); else m.removeAttribute('aria-current'); });
    const m = minis[i];
    trilhoDeMinis?.scrollTo({ left: m.offsetLeft - (trilhoDeMinis.clientWidth - m.offsetWidth) / 2, behavior: semMovimento() ? 'instant' : 'smooth' });
    acender();
    esperar();
  };
  /** No celular, a foto do palco acende quando ele está no meio da tela, e o círculo pousa no canto dela. */
  let noMeio = false;
  function acender() {
    if (mouse || f === 'parado') return;
    const vez = noMeio && !segurando ? botoes[palco.atual] : undefined;
    botoes.forEach((b) => b.toggleAttribute('data-aceso', b === vez));
    if (vez?.dataset.foto) circulo?.ir(vez.offsetLeft + vez.offsetWidth - 34, vez.offsetTop + vez.offsetHeight - 34, false); else circulo?.sair();
  }
  /** Largura do que aparece na lâmina, pela conta da folha de estilo: as que estão longe não têm tamanho para medir. */
  const largura = (i: number) => {
    const forma = Number(getComputedStyle(botoes[i]).getPropertyValue('--forma')) || 1.5;
    const margem = parseFloat(getComputedStyle(g.querySelector('[data-controles]') ?? g).paddingLeft) || 0;
    return Math.min(quadro.clientWidth - 2 * margem, quadro.clientHeight * forma);
  };
  // As vizinhas à vista nos lados são do carrossel; no destaque, quem mostra as outras são as miniaturas
  const palco = new Palco(quadro, laminas, { troca: trocaEscolhida(), aoMudar, largura, vizinhas: g.dataset.modo === 'carrossel' });
  const regua = new ResizeObserver(() => { palco.medir(); acender(); });
  regua.observe(quadro);
  if (mouse && circulo) circuloNoMouse(circulo, quadro, signal);

  /** Espera a foto escolhida chegar, para a passagem não mostrar um quadro vazio. Rede lenta não trava o botão. */
  const mostrar = async (i: number) => {
    laminas[i].removeAttribute('data-longe');
    const img = laminas[i].querySelector('img');
    if (img && !img.complete) { img.loading = 'eager'; await Promise.race([img.decode().catch(() => {}), new Promise((r) => setTimeout(r, 500))]); }
    if (!signal.aborted) palco.ir(i);
  };

  g.addEventListener('click', (e) => {
    const alvo = e.target as Element;
    const anda = alvo.closest<HTMLElement>('[data-anda]');
    const mini = alvo.closest<HTMLElement>('[data-ir]');
    if (anda) palco.andar(Number(anda.dataset.anda));
    else if (mini) mostrar(Number(mini.dataset.ir));
    else if (alvo === quadro) { const i = palco.vizinhaEm(e.clientX, e.clientY); if (i !== undefined) palco.ir(i); }
  }, { signal });
  g.addEventListener('keydown', (e) => {
    const passo = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!passo) return;
    e.preventDefault();
    const naFoto = quadro.contains(document.activeElement);
    palco.andar(passo);
    // Quem estava com o foco na foto continua com o foco na foto
    if (naFoto) palco.focar();
  }, { signal });
  quadro.addEventListener('trazer', (e) => palco.ir((e as CustomEvent<number>).detail, true), { signal });

  // Passar sozinho: só com a galeria na tela e ninguém mexendo nela, e sempre com o botão de pausar
  const pausa = g.querySelector<HTMLElement>('[data-pausa]');
  let relogio = 0;
  let aVista = false;
  let segurando = false;
  let sobre = false;
  let pausado = !pausa || semMovimento();
  function esperar() {
    clearTimeout(relogio);
    if (pausado || !aVista || segurando || sobre || document.hidden) return;
    relogio = window.setTimeout(() => { if (document.querySelector('dialog[open]')) esperar(); else palco.andar(1); }, CADA);
  }
  const pintarPausa = () => { if (!pausa) return; pausa.toggleAttribute('data-parado', pausado); pausa.setAttribute('aria-label', pausado ? 'Passar sozinho' : 'Pausar'); g.querySelector('.galeria-conta')?.setAttribute('aria-live', pausado ? 'polite' : 'off'); };
  pintarPausa();
  pausa?.addEventListener('click', () => { pausado = !pausado; pintarPausa(); esperar(); }, { signal });
  document.addEventListener('visibilitychange', esperar, { signal });
  quadro.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') { sobre = true; esperar(); } }, { signal });
  quadro.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') { sobre = false; esperar(); } }, { signal });
  g.addEventListener('focusin', (e) => { if ((e.target as Element).matches(':focus-visible')) { sobre = true; esperar(); } }, { signal });
  g.addEventListener('focusout', () => { sobre = false; esperar(); }, { signal });
  comODedo(palco, quadro, signal, { aoSegurar: (sim) => { segurando = sim; g.toggleAttribute('data-puxando', sim); acender(); esperar(); } });
  const cego = quandoAVista(quadro, (sim) => { aVista = sim; esperar(); });
  const olhoDoMeio = new IntersectionObserver((v) => { noMeio = v[v.length - 1].isIntersecting; acender(); }, { rootMargin: '-42% 0px -42%' });
  olhoDoMeio.observe(quadro);

  aoMudar(0);
  return () => { desligar(); regua.disconnect(); cego(); olhoDoMeio.disconnect(); clearTimeout(relogio); palco.desfazer(); circulo?.desfazer(); };
}

function controle() {
  const c = new AbortController();
  return { signal: c.signal, desligar: () => c.abort() };
}

aoAbrirPagina(() => {
  const jeitos: Record<string, (g: HTMLElement) => Desfazer | undefined> = { carrossel: umPorVez, destaque: umPorVez, faixa: emFaixa };
  const desfazer = [...document.querySelectorAll<HTMLElement>('[data-galeria]')].map((g) => (jeitos[g.dataset.modo ?? ''] ?? emLinhas)(g));
  return () => desfazer.forEach((d) => d?.());
}, true);
