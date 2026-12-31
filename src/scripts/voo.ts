import { animar, Mola, parar } from './mola';

/**
 * A imagem que cresce do lugar dela na página até a tela cheia, e volta. Serve à foto ampliada e ao vídeo.
 * As duas pontas são medidas a cada quadro: se a página rolar ou a foto se alargar no meio do caminho, a imagem acerta o alvo.
 */
export interface Lugar {
  /** A imagem inteira, mesmo a parte que a moldura esconde. */
  x: number; y: number; w: number; h: number;
  /** A janela por onde ela aparece: esquerda, topo, direita, base e o arredondado dos cantos. */
  janela: readonly [number, number, number, number, number];
}

/** Lê onde está uma imagem recortada (object-fit: cover) dentro da moldura dela. */
export function noRecorte(img: HTMLImageElement, moldura: Element): () => Lugar {
  const r = img.naturalWidth / img.naturalHeight;
  const [fx = 0.5, fy = 0.5] = getComputedStyle(img).objectPosition.split(' ').map((v) => parseFloat(v) / 100);
  const raio = parseFloat(getComputedStyle(moldura).borderTopLeftRadius) || 0;
  return () => {
    const c = img.getBoundingClientRect();
    const m = moldura.getBoundingClientRect();
    const w = Math.max(c.width, c.height * r);
    const h = w / r;
    return { x: c.left - (w - c.width) * fx, y: c.top - (h - c.height) * fy, w, h, janela: [m.left, m.top, m.right, m.bottom, raio] };
  };
}

/** Uma moldura que ainda não tem a imagem dentro: diz onde ela ficaria, cobrindo tudo. */
export function naMoldura(moldura: Element, r: number): () => Lugar {
  const raio = parseFloat(getComputedStyle(moldura).borderTopLeftRadius) || 0;
  return () => {
    const m = moldura.getBoundingClientRect();
    const w = Math.max(m.width, m.height * r);
    const h = w / r;
    return { x: m.left - (w - m.width) / 2, y: m.top - (h - m.height) / 2, w, h, janela: [m.left, m.top, m.right, m.bottom, raio] };
  };
}

/**
 * O toque encontrou a janela já indo embora: ele vale para o que está embaixo dela, na página. Fica de fora o que não foi
 * apontado ali de propósito: a tecla Enter, o segundo toque de um toque duplo e os botões da própria janela.
 */
export function deixarPassar(e: MouseEvent) {
  if (e.detail === 1 && !(e.target as Element).closest('button')) document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('a, button')?.click();
}

export class Voo {
  readonly img: HTMLImageElement;
  private readonly p: Mola;
  private aoChegar?: () => void;
  private largura = 0;

  /** `de` é o lugar na página e `ate`, o da tela cheia. `inicio`: 0 na página, 1 na tela cheia. */
  constructor(dono: HTMLElement, imagem: HTMLImageElement, private readonly de: () => Lugar, private readonly ate: () => Lugar, inicio: 0 | 1, rigidez: number) {
    this.p = new Mola(inicio, rigidez, 0.0025);
    this.img = new Image();
    this.img.className = 'voo';
    this.img.alt = '';
    this.img.decoding = 'sync';
    this.img.src = imagem.currentSrc || imagem.src;
    this.pintar();
    dono.append(this.img);
  }

  /** Leva até uma das pontas. Se mudarem de ideia no meio do caminho, só vale o último pedido. */
  ir(ponta: 0 | 1, aoChegar: () => void) {
    this.p.alvo = ponta;
    this.aoChegar = aoChegar;
    animar(this.passo);
  }

  /** Falta tão pouco que terminar agora não dá tranco. */
  get quase() { return Math.abs(this.p.x - this.p.alvo) < 0.1; }

  /** Termina já: quem tem pressa não espera a animação. */
  chegar() {
    parar(this.passo);
    this.p.parar();
    this.pintar();
    const f = this.aoChegar;
    this.aoChegar = undefined;
    f?.();
  }

  private readonly passo = (dt: number) => {
    const segue = this.p.andar(dt);
    if (segue) this.pintar(); else this.chegar();
    return segue;
  };

  private pintar() {
    const a = this.de();
    const b = this.ate();
    const { x: p } = this.p;
    const meio = (de: number, ate: number) => de + (ate - de) * p;
    if (!this.largura) {
      this.largura = Math.max(a.w, b.w);
      this.img.style.width = `${this.largura}px`;
      this.img.style.height = `${(this.largura * b.h) / b.w}px`;
    }
    const s = meio(a.w, b.w) / this.largura;
    const x = meio(a.x, b.x);
    const y = meio(a.y, b.y);
    const w = meio(a.w, b.w);
    const h = meio(a.h, b.h);
    const [esq, topo, dir, base, raio] = a.janela.map((v, i) => meio(v, b.janela[i]));
    const borda = (v: number) => `${Math.max(0, v / s).toFixed(2)}px`;
    this.img.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) scale(${s.toFixed(5)})`;
    this.img.style.clipPath = `inset(${borda(topo - y)} ${borda(x + w - dir)} ${borda(y + h - base)} ${borda(esq - x)} round ${borda(raio)})`;
  }

  sumir() { parar(this.passo); this.aoChegar = undefined; this.img.remove(); }
}
