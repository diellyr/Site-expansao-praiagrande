import { SEM_RITMO, type ModoDeRostos, type Ritmo, type Troca } from '../dominio/movimento';
import { correndo } from './entradas';
import { animar, Mola, parar } from './mola';
import { aoAbrirPagina, forca } from './pagina';
import { Rastro } from './rastro';

/**
 * A fileira de fotos de "Integrantes e departamentos", na página inicial, no jeito escolhido no painel (componentes/Rostos.astro).
 * Ela dá a volta sem emenda e vai atrás de um alvo com uma mola. Os jeitos só diferem em quem empurra o alvo: o tempo, um
 * relógio, a rolagem da página ou a mão de quem visita, que vale em todos eles, com o mouse e com o dedo.
 */
type Desfazer = () => void;

/** Correndo, quantas fotos passam por segundo. */
const CORRE: Record<Ritmo, number> = { devagar: 0.17, medio: 0.32, rapido: 0.6 };
/** De uma em uma ou trocando no lugar, quantos segundos até a próxima. */
const ESPERA: Record<Ritmo, number> = { devagar: 4.5, medio: 3, rapido: 1.8 };
/** Com a rolagem, quanto as fotos andam de lado para cada ponto que a página anda. */
const DA_ROLAGEM = 0.35;
/** Com menos fotos que isto, a mesma pessoa apareceria várias vezes na tela: elas ficam paradas. */
const MINIMO = 4;
/** Quantas fotos, de cada lado da tela, já vão chegando. Todas de uma vez pesariam para quem só passa por aqui. */
const ADIANTE = 5;
/** Depois destes milésimos com o dedo parado nas fotos, a pessoa está olhando para elas, e não abrindo a página. */
const OLHAR = 450;

const resto = (a: number, b: number) => ((a % b) + b) % b;

/** Por que as fotos não devem andar sozinhas agora. Sem nenhum motivo, elas andam. */
type Motivo = 'longe' | 'escondida' | 'pausa' | 'mouse' | 'foco' | 'mao';

class Licenca {
  private readonly motivos = new Set<Motivo>(['longe']);
  constructor(private readonly aoMudar: () => void) {}
  get livre() { return !this.motivos.size; }
  tem(m: Motivo) { return this.motivos.has(m); }
  marcar(m: Motivo, sim: boolean) {
    if (sim === this.motivos.has(m)) return;
    if (sim) this.motivos.add(m); else this.motivos.delete(m);
    this.aoMudar();
  }
}

/** Liga a licença a quem visita: a tela, o botão de pausar, o mouse, o dedo e o teclado. Avisa quando a fileira está para aparecer. */
function vigiar(l: Licenca, peca: HTMLElement, fotos: HTMLElement, signal: AbortSignal, chegando: () => void): Desfazer {
  const naTela = new IntersectionObserver((v) => l.marcar('longe', !v[v.length - 1].isIntersecting));
  naTela.observe(fotos);
  // As fotos que ainda vão entrar pela borda também precisam chegar antes da hora: o navegador não conta com elas
  const perto = new IntersectionObserver((v) => {
    if (!v[v.length - 1].isIntersecting) return;
    perto.disconnect();
    chegando();
  }, { rootMargin: '900px 0px' });
  perto.observe(fotos);
  document.addEventListener('visibilitychange', () => l.marcar('escondida', document.hidden), { signal });
  // Só quando o mouse anda por cima delas. Quem rola a página com ele parado ali quer ver a fileira correr.
  fotos.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && (e.movementX || e.movementY)) l.marcar('mouse', true); }, { signal });
  fotos.addEventListener('pointerleave', () => l.marcar('mouse', false), { signal });
  fotos.addEventListener('focus', () => l.marcar('foco', fotos.matches(':focus-visible')), { signal });
  fotos.addEventListener('blur', () => l.marcar('foco', false), { signal });
  // O dedo encostado segura as fotos. Se ele fica ali ou se as arrasta (data-segurada), é para olhar: o navegador não abre o menu
  // dele por cima e soltar não muda de página. O clique do teclado vem com detail 0 e vale sempre.
  let encostado = 0;
  const soltou = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' || !e.isPrimary) return;
    clearTimeout(encostado);
    l.marcar('mao', false);
  };
  fotos.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary) return;
    delete fotos.dataset.segurada;
    if (e.pointerType === 'mouse') return;
    l.marcar('mao', true);
    encostado = window.setTimeout(() => { fotos.dataset.segurada = ''; }, OLHAR);
  }, { signal });
  fotos.addEventListener('pointerup', soltou, { signal });
  fotos.addEventListener('pointercancel', soltou, { signal });
  fotos.addEventListener('contextmenu', (e) => { if (l.tem('mao')) e.preventDefault(); }, { signal });
  fotos.addEventListener('click', (e) => { if (e.detail && 'segurada' in fotos.dataset) { e.preventDefault(); e.stopPropagation(); } }, { signal, capture: true });
  fotos.addEventListener('dragstart', (e) => e.preventDefault(), { signal });
  const botao = peca.querySelector<HTMLElement>('[data-pausa]');
  botao?.addEventListener('click', () => {
    const parado = !l.tem('pausa');
    botao.toggleAttribute('data-parado', parado);
    botao.setAttribute('aria-label', parado ? 'Passar as fotos' : 'Pausar as fotos');
    l.marcar('pausa', parado);
  }, { signal });
  return () => { naTela.disconnect(); perto.disconnect(); clearTimeout(encostado); };
}

// ---------------------------------------------------------------- a fileira que anda

interface Fileira { el: HTMLElement; n: number; /** 1: o alvo cresce e as fotos vão para a esquerda. */ sentido: 1 | -1; vistas: string[]; /** A da ponta, quando as vizinhas foram chamadas. */ ponta: number }

/** A do meio em destaque: até quantas fotos de distância do centro o crescimento alcança. */
const ALCANCE = 1.7;

function queAnda(peca: HTMLElement, fotos: HTMLElement, modo: ModoDeRostos, ritmo: Ritmo): Desfazer {
  const controle = new AbortController();
  const { signal } = controle;
  const fileiras: Fileira[] = [...fotos.querySelectorAll<HTMLElement>('[data-fileira]')].map((el, i) => ({ el, n: el.children.length, sentido: (modo === 'direita') === (i === 0) ? -1 : 1, vistas: [], ponta: NaN }));
  const corre = !SEM_RITMO.includes(modo) && modo !== 'passo';
  const acompanha = forca() === 'marcante';
  /** Quantas fotos já passaram. A conta é em fotos para a fileira continuar no mesmo lugar quando a tela muda de tamanho. */
  const x = new Mola(0, modo === 'passo' ? 6 : 5, 0.0008);
  let largura = 0;
  /** De uma foto até a seguinte. */
  let passo = 0;
  let margem = 0;
  let tela = 0;
  let cresce = 0;
  let perto = false;
  let adiante = ADIANTE;

  const pintar = () => fileiras.forEach((f, i) => {
    // A segunda começa meia foto adiante, como numa parede de tijolos
    const anda = resto((f.sentido * x.x + i / 2) * passo - margem, f.n * passo) + margem;
    f.el.style.transform = `translate3d(${(-anda).toFixed(2)}px, 0, 0)`;
    if (modo === 'centro') destacar(f, anda);
    if (perto) chamar(f, Math.floor(anda / passo));
  });

  /** Pede ao navegador as fotos da tela e as vizinhas delas, e também as cópias, que dão a volta. */
  const chamar = (f: Fileira, ponta: number) => {
    if (ponta === f.ponta) return;
    f.ponta = ponta;
    const todas = f.el.children as HTMLCollectionOf<HTMLImageElement>;
    for (let k = ponta - adiante; k <= ponta + tela / passo + adiante; k += 1) for (let i = resto(k, f.n); i < todas.length; i += f.n) todas[i].loading = 'eager';
  };

  /** Um arrasto com embalo leva mais de uma tela de fotos: quem já pôs a mão nelas as recebe com mais folga. */
  const folgar = () => {
    if (adiante > ADIANTE) return;
    adiante += Math.ceil(tela / passo);
    for (const f of fileiras) f.ponta = NaN;
  };

  /** A foto que passa pelo meio da tela cresce e acende. As vizinhas se apoiam umas nas outras a partir dela, e o vão não muda. */
  const destacar = (f: Fileira, anda: number) => {
    const fotosDaqui = f.el.children as HTMLCollectionOf<HTMLElement>;
    const meio = (anda + (tela - largura) / 2 - margem) / passo;
    const brilho = (i: number) => Math.cos((Math.PI * Math.min(ALCANCE, Math.abs(i - meio))) / (2 * ALCANCE)) ** 2;
    const lado = (i: number) => largura * (1 + cresce * brilho(i));
    const perto = Math.round(meio);
    const por = (i: number, x: number) => {
      const jeito = `translateX(${(x - (i - meio) * passo).toFixed(2)}px) scale(${(lado(i) / largura).toFixed(4)})`;
      if (f.vistas[i] === jeito) return;
      f.vistas[i] = jeito;
      fotosDaqui[i].style.transform = jeito;
      fotosDaqui[i].style.opacity = (0.45 + 0.55 * brilho(i)).toFixed(3);
    };
    // Entre uma foto e a outra, a do meio troca de dona sem salto: no ponto de troca as duas contas dão o mesmo lugar
    const centro = (perto - meio) * (passo + lado(meio + 0.5) - largura);
    por(perto, centro);
    // Só as que estão na tela e as que já vão entrar: das outras ninguém vê a conta
    const borda = tela / 2 + 2 * passo;
    for (const para of [1, -1]) for (let i = perto + para, x = centro; i >= 0 && i < fotosDaqui.length && Math.abs(x) < borda; i += para) { x += para * (passo - largura + (lado(i - para) + lado(i)) / 2); por(i, x); }
  };

  const andar = (dt: number) => {
    // Quem rola a página dá um embalo na fileira, que logo volta ao passo dela
    const empurra = corre && licenca.livre ? CORRE[ritmo] * (acompanha ? 1 + 0.9 * Math.min(2.5, correndo()) : 1) : 0;
    x.alvo += empurra * dt;
    const segue = x.andar(dt);
    pintar();
    return !licenca.tem('longe') && (segue || empurra > 0);
  };

  let relogio = 0;
  const esperar = () => {
    clearTimeout(relogio);
    if (modo === 'passo' && licenca.livre) relogio = window.setTimeout(() => { x.alvo = Math.round(x.alvo) + 1; animar(andar); esperar(); }, ESPERA[ritmo] * 1000);
  };
  const licenca = new Licenca(() => { animar(andar); esperar(); });
  const cego = vigiar(licenca, peca, fotos, signal, () => { perto = true; pintar(); });

  const medir = () => {
    const [{ el }] = fileiras;
    const s = getComputedStyle(el);
    largura = parseFloat(getComputedStyle(el.firstElementChild!).width);
    passo = largura + parseFloat(s.columnGap);
    margem = parseFloat(s.paddingLeft);
    tela = fotos.clientWidth;
    cresce = Number(getComputedStyle(fotos).getPropertyValue('--cresce')) || 0;
    // Depois da última vêm as primeiras de novo, até a ponta nunca aparecer
    for (const f of fileiras) {
      for (let k = f.el.children.length; k < f.n + Math.ceil(tela / passo) + 1; k += 1) f.el.append(f.el.children[k % f.n].cloneNode());
      f.ponta = NaN;
    }
    pintar();
  };
  const regua = new ResizeObserver(medir);
  regua.observe(fotos);

  if (modo === 'rolagem') {
    let y = scrollY;
    addEventListener('scroll', () => {
      const andou = Math.max(-innerHeight, Math.min(innerHeight, scrollY - y));
      y = scrollY;
      if (licenca.tem('longe')) return;
      x.alvo += (andou * DA_ROLAGEM) / passo;
      animar(andar);
    }, { passive: true, signal });
  }

  // ------------------------------------------------------------ a mão: o dedo ou o mouse levam a fileira, e ela segue com o embalo

  const sentidoDe = (alvo: EventTarget | null) => fileiras.find((f) => f.el.contains(alvo as Node))?.sentido ?? 1;
  const rastro = new Rastro();
  let quem = -1;
  let sentido = 1;
  let inicio = 0;
  let de = 0;
  let puxou = false;
  fotos.addEventListener('pointerdown', (e) => {
    if (quem >= 0 || e.button) return;
    quem = e.pointerId;
    inicio = e.clientX;
    // Com duas fileiras, a que está na mão vai com ela e a outra vai para o outro lado
    sentido = sentidoDe(e.target);
    puxou = false;
    rastro.comecar(e);
  }, { signal });
  fotos.addEventListener('pointermove', (e) => {
    if (e.pointerId !== quem) return;
    if (!puxou) {
      if (Math.abs(e.clientX - inicio) < 6) return;
      puxou = true;
      inicio = e.clientX;
      de = x.x;
      peca.dataset.puxando = '';
      fotos.dataset.segurada = '';
      folgar();
      fotos.setPointerCapture(quem);
      licenca.marcar('mao', true);
    }
    rastro.seguir(e);
    x.parar(de - (sentido * (e.clientX - inicio)) / passo);
    pintar();
  }, { signal });
  const soltar = (e: PointerEvent) => {
    if (e.pointerId !== quem) return;
    quem = -1;
    if (puxou) {
      delete peca.dataset.puxando;
      const v = e.type === 'pointercancel' ? 0 : (-sentido * rastro.soltar(e).x * 1000) / passo;
      x.v = Math.max(-14, Math.min(14, v));
      x.alvo = x.x + 0.4 * x.v;
      if (modo === 'passo') x.alvo = Math.round(x.alvo);
    }
    licenca.marcar('mao', false);
  };
  fotos.addEventListener('pointerup', soltar, { signal });
  fotos.addEventListener('pointercancel', soltar, { signal });
  // Dois dedos de lado no touchpad. Para cima e para baixo, quem anda é a página.
  fotos.addEventListener('wheel', (e) => {
    if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
    e.preventDefault();
    folgar();
    x.alvo += (sentidoDe(e.target) * e.deltaX * (e.deltaMode ? 16 : 1)) / passo;
    animar(andar);
  }, { signal, passive: false });

  return () => { controle.abort(); cego(); regua.disconnect(); clearTimeout(relogio); parar(andar); };
}

// ---------------------------------------------------------------- as fotos que se trocam no lugar

interface Passagem { sai?: Keyframe[]; chega?: Keyframe[]; /** A que sai passa por cima. */ porCima?: boolean }
/** Como uma foto dá lugar à outra. São os mesmos desenhos da galeria (scripts/palco.ts). */
const PASSAGENS: Record<Exclude<Troca, 'nenhuma'>, Passagem> = {
  deslizar: { sai: [{ translate: '0' }, { translate: '-100%' }], chega: [{ translate: '100%' }, { translate: '0' }] },
  dissolver: { chega: [{ opacity: 0, scale: 1.06 }, { opacity: 1, scale: 1 }] },
  aproximar: { sai: [{ opacity: 1, scale: 1 }, { opacity: 0, scale: 1.55 }], chega: [{ scale: 0.72 }, { scale: 1 }], porCima: true },
  cortina: { sai: [{ translate: '0' }, { translate: '-16%' }], chega: [{ clipPath: 'inset(0 0 0 100%)' }, { clipPath: 'inset(0)' }] },
};

function queSeTroca(peca: HTMLElement, fotos: HTMLElement, ritmo: Ritmo, troca: Troca): Desfazer {
  const controle = new AbortController();
  const fileira = fotos.querySelector<HTMLElement>('[data-fileira]')!;
  const todas = [...fileira.children] as HTMLImageElement[];
  let casas: HTMLElement[] = [];
  let fila: HTMLImageElement[] = [];
  let vez = 0;
  let salto = 1;
  let relogio = 0;
  let perto = false;

  /** As fotos à vista e as duas próximas da fila, para a troca não esperar por elas. */
  const chamar = () => { if (perto) for (const f of [...casas.map((c) => c.lastElementChild as HTMLImageElement), ...fila.slice(0, 2)]) f.loading = 'eager'; };

  /** Cada lugar da fileira vira uma casa, e quem não coube espera na fila. Refaz quando a tela muda e cabem mais ou menos. */
  const montar = () => {
    fileira.style.removeProperty('--casas');
    const cabem = getComputedStyle(fileira).gridTemplateColumns.split(' ').length;
    // Sempre sobram duas na fila: assim a que acabou de sair não volta na vez seguinte
    const n = Math.min(cabem, todas.length - 2);
    fileira.style.setProperty('--casas', String(n));
    if (n === casas.length) return;
    casas = todas.slice(0, n).map((foto) => { const c = document.createElement('span'); c.className = 'rostos-casa'; c.append(foto); return c; });
    fila = todas.slice(n);
    fileira.replaceChildren(...casas);
    vez = 0;
    // De salto em salto, para não parecer uma onda que vai da esquerda para a direita
    const divide = (a: number, b: number): number => (b ? divide(b, a % b) : a);
    for (salto = Math.max(1, Math.round(n * 0.6)); divide(salto, n) !== 1;) salto += 1;
    chamar();
  };

  const trocar = async () => {
    const casa = casas[vez];
    vez = (vez + salto) % casas.length;
    const velha = casa.firstElementChild as HTMLImageElement;
    const nova = fila.shift()!;
    nova.loading = 'eager';
    nova.style.visibility = 'hidden';
    casa.append(nova);
    // Espera a foto chegar, para a passagem não mostrar um quadro vazio. Se ela demorar, quem estava fica.
    const chegou = await Promise.race([nova.decode().then(() => true, () => false), new Promise<boolean>((r) => { setTimeout(r, 2500, false); })]);
    nova.style.visibility = '';
    if (controle.signal.aborted || !casa.isConnected) return;
    const [sai, entra] = chegou ? [velha, nova] : [nova, velha];
    if (chegou && troca !== 'nenhuma') {
      const { sai: daVelha, chega: daNova, porCima } = PASSAGENS[troca];
      const tempo = { duration: forca() === 'discreto' ? 760 : 1050, easing: troca === 'dissolver' ? 'ease-in-out' : 'cubic-bezier(0.7, 0, 0.15, 1)' };
      if (porCima) velha.style.zIndex = '1';
      await Promise.all([daVelha && velha.animate(daVelha, { ...tempo, fill: 'forwards' }), nova.animate(daNova!, tempo)].map((a) => a && a.finished.catch(() => {})));
      velha.getAnimations().forEach((a) => a.cancel());
      velha.style.zIndex = '';
    }
    // Se a tela mudou no meio da troca, a casa já é outra e as fotos foram distribuídas de novo
    if (!casa.isConnected || !casa.contains(entra)) return;
    sai.remove();
    fila.push(sai);
    chamar();
  };

  const esperar = () => {
    clearTimeout(relogio);
    if (licenca.livre) relogio = window.setTimeout(async () => { await trocar(); esperar(); }, ESPERA[ritmo] * 1000);
  };
  const licenca = new Licenca(esperar);
  const cego = vigiar(licenca, peca, fotos, controle.signal, () => { perto = true; chamar(); });
  const regua = new ResizeObserver(montar);
  regua.observe(fotos);
  montar();
  return () => { controle.abort(); cego(); regua.disconnect(); clearTimeout(relogio); };
}

aoAbrirPagina(() => {
  const peca = document.querySelector<HTMLElement>('[data-rostos]');
  const fotos = peca?.querySelector<HTMLElement>('.rostos-fotos');
  if (!peca || !fotos || forca() === 'parado' || fotos.querySelectorAll('img').length < MINIMO) return undefined;
  const modo = peca.dataset.modo as ModoDeRostos;
  const ritmo = peca.dataset.ritmo as Ritmo;
  peca.dataset.ligada = '';
  // Até aqui dava para passar a fileira de lado, e quem passou a encontraria torta
  fotos.scrollLeft = 0;
  return modo === 'lugar' ? queSeTroca(peca, fotos, ritmo, peca.dataset.passagem as Troca) : queAnda(peca, fotos, modo, ritmo);
}, true);
