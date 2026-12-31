import { animar, Mola, parar } from './mola';
import type { Troca } from '../dominio/movimento';

/**
 * Mostra uma foto (ou um vídeo) por vez e faz a passagem de uma para a outra: no carrossel, no destaque e na foto ampliada.
 * Tudo sai de um número só, a posição: 2 é a terceira foto inteira, 2,5 é o meio do caminho até a quarta. O botão leva a
 * posição até o lugar com uma mola, e o dedo segura a posição na mão. Por isso o arrasto funciona nos cinco jeitos de trocar.
 */
interface Opcoes {
  troca: Troca;
  /** Largura do que aparece dentro de cada lâmina. */
  largura: (i: number) => number;
  /** Ao deslizar, deixa as vizinhas à vista nos lados. */
  vizinhas?: boolean;
  /** Chamado assim que outra foto é escolhida, antes de a passagem terminar. */
  aoMudar?: (i: number) => void;
  /** Rapidez da passagem. */
  rigidez?: number;
}

const VAO = 14;
const macio = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const volta = (k: number, n: number) => ((k % n) + n) % n;

export class Palco {
  private readonly pos: Mola;
  private larguras: number[] = [];
  private W = 0;
  /** Há fotos bastantes para as vizinhas aparecerem dos dois lados sem ninguém trocar de lado à vista. */
  private comVizinhas = false;
  /** A foto escolhida, contada sem voltar ao começo: depois da última vem n, que é a primeira de novo. */
  private alvo = 0;
  readonly n: number;

  constructor(readonly quadro: HTMLElement, readonly laminas: HTMLElement[], private readonly o: Opcoes) {
    this.n = laminas.length;
    this.pos = new Mola(0, o.rigidez ?? 7.5, 0.0004);
    this.medir();
  }

  get atual() { return volta(this.alvo, this.n); }
  get parado() { return this.pos.x === this.alvo; }

  medir() {
    this.W = this.quadro.clientWidth;
    this.larguras = this.o.troca === 'deslizar' ? this.laminas.map((_, i) => this.o.largura(i)) : [];
    const volta = this.larguras.reduce((a, b) => a + b + VAO, 0) - Math.max(0, ...this.larguras);
    this.comVizinhas = Boolean(this.o.vizinhas) && this.n > 2 && volta > this.W * 1.12;
    this.pintar();
  }

  /** Vai até a foto `i` pelo caminho mais curto. `jaLa` troca sem passagem. */
  ir(i: number, jaLa = false) {
    let passo = volta(i - this.atual, this.n);
    if (passo > this.n / 2) passo -= this.n;
    this.andar(passo, jaLa);
  }

  andar(passo: number, jaLa = false) {
    if (passo) { this.alvo += passo; this.o.aoMudar?.(this.atual); }
    // De longe, a passagem é uma só: as fotos do meio não desfilam
    if (Math.abs(this.alvo - this.pos.x) > 1.5 && !this.comVizinhas) this.pos.x = this.alvo - Math.sign(this.alvo - this.pos.x);
    if (jaLa || this.o.troca === 'nenhuma') { this.pos.parar(this.alvo); this.pintar(); return; }
    this.pos.alvo = this.alvo;
    animar(this.quadroAQuadro);
  }

  /** Leva o foco do teclado para a foto escolhida. Ela só apareceria no quadro seguinte, e o que está escondido não recebe foco. */
  focar() {
    const el = this.laminas[this.atual];
    el.inert = false;
    el.style.visibility = '';
    el.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
  }

  private readonly quadroAQuadro = (dt: number) => { const segue = this.pos.andar(dt); this.pintar(); return segue; };

  // ------------------------------------------------------------ o dedo segura a posição

  private inicio = 0;
  segurar() { parar(this.quadroAQuadro); this.pos.v = 0; this.inicio = this.pos.x; }
  /** `dx`: quantos pontos o dedo andou desde que encostou. */
  arrastar(dx: number) {
    if (this.o.troca === 'nenhuma') return;
    const p = Math.max(this.inicio - 1.2, Math.min(this.inicio + 1.2, this.inicio - dx / this.passoEmPontos()));
    this.pos.x = p;
    this.pintar();
  }
  /** Solta. `v`: velocidade do dedo, em pontos por milissegundo. */
  soltar(dx: number, v: number) {
    const andou = dx / this.passoEmPontos();
    const passo = Math.abs(andou) > 0.22 || (Math.abs(v) > 0.3 && Math.abs(dx) > 18 && Math.sign(v) === Math.sign(dx)) ? -Math.sign(dx) : 0;
    this.pos.v = this.o.troca === 'nenhuma' ? 0 : (-v * 1000) / this.passoEmPontos();
    const alvo = Math.round(this.inicio) + passo;
    this.andar(alvo - this.alvo);
  }
  private passoEmPontos() {
    const k = Math.round(this.inicio);
    return this.o.troca === 'deslizar' ? this.entre(k, k + 1) : Math.min(this.W * 0.86, 720);
  }

  /** Ao deslizar, a distância entre os centros de duas seguidas. A próxima vem logo atrás, mesmo que a foto seja bem mais estreita que o palco. */
  private entre(a: number, b: number) {
    const juntas = (this.larguras[volta(a, this.n)] + this.larguras[volta(b, this.n)]) / 2 + VAO;
    return this.comVizinhas ? juntas : Math.min(juntas + this.W * 0.08, this.W + 2 * VAO);
  }

  // ------------------------------------------------------------ desenho

  private pintar() {
    const p = this.pos.x;
    const base = Math.floor(p + 1e-6);
    const resto = p - base;
    const mostradas = new Map<number, number>();
    const [antes, depois] = this.comVizinhas ? [2, 3] : [0, resto > 1e-6 ? 1 : 0];
    for (let k = base - antes; k <= base + depois; k += 1) {
      const i = volta(k, this.n);
      const ja = mostradas.get(i);
      if (ja === undefined || Math.abs(k - p) < Math.abs(ja - p)) mostradas.set(i, k);
    }
    this.laminas.forEach((el, i) => {
      const k = mostradas.get(i);
      // As que vêm a seguir ficam prontas, sem aparecer; as outras nem existem para o navegador, e as fotos delas não são baixadas
      const longe = k === undefined && Math.min(volta(i - this.alvo, this.n), volta(this.alvo - i, this.n)) > 1;
      el.toggleAttribute('data-longe', longe);
      el.style.visibility = k === undefined ? 'hidden' : '';
      el.inert = i !== this.atual;
      if (k !== undefined) this.vestir(el, k - p, k, base, resto);
    });
  }

  private vestir(el: HTMLElement, d: number, k: number, base: number, resto: number) {
    const longe = Math.abs(d);
    let mover = 'none';
    let opaca = 1;
    let corte = '';
    let dentro = '';
    let z = 1;
    switch (this.o.troca) {
      case 'deslizar': {
        // Soma os passos da foto que está no centro até esta
        let x = -resto * this.entre(base, base + 1);
        for (let j = base; j < k; j += 1) x += this.entre(j, j + 1);
        for (let j = base; j > k; j -= 1) x -= this.entre(j - 1, j);
        mover = `translate3d(${x.toFixed(2)}px, 0, 0)`;
        if (this.comVizinhas) {
          mover += ` scale(${(1 - 0.05 * Math.min(1, longe)).toFixed(4)})`;
          opaca = longe <= 1 ? 1 - 0.62 * longe : Math.max(0, 0.38 - 0.26 * (longe - 1));
        // Quem pararia ainda dentro do palco se apaga no caminho
        } else if (d && this.entre(base, base + 1) - this.larguras[volta(k, this.n)] / 2 < this.W / 2) opaca = 1 - macio(0.3, 1, longe);
        break;
      }
      case 'dissolver':
        opaca = d > 0 ? 1 - macio(0.25, 1, d) : 1 - macio(0.2, 1, longe);
        mover = `scale(${(1 + (d > 0 ? 0.06 : 0.03) * d).toFixed(4)})`;
        z = d > 0 ? 2 : 1;
        break;
      case 'aproximar':
        opaca = d > 0 ? 1 - macio(0.1, 0.95, d) : 1 - macio(0.1, 0.8, longe);
        mover = `scale(${(d > 0 ? 1 - 0.3 * d : 1 + 0.55 * longe).toFixed(4)})`;
        z = d > 0 ? 1 : 2;
        break;
      case 'cortina':
        // A divisa atravessa o palco: de um lado a foto que sai, do outro a que chega
        corte = d === 0 ? '' : d > 0 ? `inset(0 0 0 ${(d * 100).toFixed(2)}%)` : `inset(0 ${(longe * 100).toFixed(2)}% 0 0)`;
        dentro = d === 0 ? '' : `${(d * 0.16 * this.W).toFixed(2)}px 0`;
        break;
      default:
    }
    el.style.transform = mover === 'none' ? '' : mover;
    el.style.opacity = opaca === 1 ? '' : opaca.toFixed(3);
    el.style.clipPath = corte;
    el.style.zIndex = String(z);
    const miolo = el.firstElementChild as HTMLElement | null;
    if (miolo) miolo.style.translate = dentro;
  }

  /** A vizinha que está embaixo deste ponto da tela, se houver. */
  vizinhaEm(x: number, y: number): number | undefined {
    if (!this.comVizinhas) return undefined;
    const i = this.laminas.findIndex((el, j) => {
      if (j === this.atual || el.style.visibility === 'hidden' || !el.firstElementChild) return false;
      const r = el.firstElementChild.getBoundingClientRect();
      return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
    });
    return i < 0 ? undefined : i;
  }

  desfazer() { parar(this.quadroAQuadro); }
}

interface Gestos {
  aoSegurar?: (sim: boolean) => void;
  /** Diz se o arrasto vale agora. */
  pode?: () => boolean;
  /** Arrasto para cima e para baixo (só na foto ampliada; numa página, esse gesto é da rolagem). */
  vertical?: { mover(dx: number, dy: number): void; soltar(dy: number, v: number): void };
}

/** Liga o dedo (e o mouse) a um palco: de lado, passa de uma para outra. */
export function comODedo(palco: Palco, alvo: HTMLElement, signal: AbortSignal, { aoSegurar, pode, vertical }: Gestos = {}) {
  let x0 = 0;
  let y0 = 0;
  let quem = -1;
  let puxando: '' | 'lado' | 'alto' = '';
  let arrastou = false;
  let rastro: { x: number; y: number; t: number }[] = [];
  alvo.addEventListener('pointerdown', (e) => {
    arrastou = false;
    // Um segundo dedo é a pinça de aumentar: o arrasto termina ali
    if (quem >= 0) { terminar(0, 0, 0, 0); return; }
    if (e.button || pode?.() === false) return;
    quem = e.pointerId; x0 = e.clientX; y0 = e.clientY; puxando = ''; rastro = [{ x: x0, y: y0, t: e.timeStamp }];
  }, { signal });
  alvo.addEventListener('pointermove', (e) => {
    if (e.pointerId !== quem) return;
    const dx = e.clientX - x0;
    const dy = e.clientY - y0;
    if (!puxando) {
      if (Math.abs(dx) >= 7 && Math.abs(dx) >= Math.abs(dy) * 1.2 && palco.n > 1) { puxando = 'lado'; palco.segurar(); aoSegurar?.(true); }
      else if (vertical && Math.abs(dy) >= 9 && Math.abs(dy) > Math.abs(dx) * 1.2) puxando = 'alto';
      else return;
      arrastou = true;
      alvo.setPointerCapture(quem);
    }
    rastro = [...rastro.filter((r) => e.timeStamp - r.t < 90), { x: e.clientX, y: e.clientY, t: e.timeStamp }];
    if (puxando === 'lado') palco.arrastar(dx); else vertical!.mover(dx, dy);
  }, { signal });
  const terminar = (dx: number, dy: number, vx: number, vy: number) => {
    quem = -1;
    const era = puxando;
    puxando = '';
    if (era === 'lado') { palco.soltar(dx, vx); aoSegurar?.(false); } else if (era === 'alto') vertical!.soltar(dy, vy);
  };
  const fim = (e: PointerEvent) => {
    if (e.pointerId !== quem) return;
    const [a] = rastro;
    const t = e.timeStamp - a.t;
    if (e.type === 'pointercancel') terminar(0, 0, 0, 0);
    else terminar(e.clientX - x0, e.clientY - y0, t > 0 ? (e.clientX - a.x) / t : 0, t > 0 ? (e.clientY - a.y) / t : 0);
  };
  alvo.addEventListener('pointerup', fim, { signal });
  alvo.addEventListener('pointercancel', fim, { signal });
  // Quem arrastou não quis clicar
  alvo.addEventListener('click', (e) => { if (arrastou) { e.preventDefault(); e.stopPropagation(); arrastou = false; } }, { signal, capture: true });
  alvo.addEventListener('dragstart', (e) => e.preventDefault(), { signal });
}
