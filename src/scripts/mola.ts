/**
 * Mola sem quique: leva um número até o alvo com começo e fim macios, e aceita mudar de alvo no meio do caminho sem tranco.
 * A conta é exata para qualquer intervalo, então o movimento é o mesmo num celular lento e num computador rápido.
 */
export class Mola {
  v = 0;
  alvo: number;
  constructor(public x: number, private readonly rigidez = 12, private readonly folga = 0.0005) { this.alvo = x; }

  /** Anda `dt` segundos. Devolve false quando chegou. */
  andar(dt: number): boolean {
    const d = this.x - this.alvo;
    if (Math.abs(d) < this.folga && Math.abs(this.v) < this.folga * this.rigidez) { this.parar(); return false; }
    const c = this.v + this.rigidez * d;
    const e = Math.exp(-this.rigidez * dt);
    this.x = this.alvo + (d + c * dt) * e;
    this.v = (c - this.rigidez * (d + c * dt)) * e;
    return true;
  }

  parar(x = this.alvo) { this.x = this.alvo = x; this.v = 0; }
}

const ativos = new Set<(dt: number) => boolean>();
let quadro = 0;
let antes = 0;

function rodar(agora: number) {
  const dt = antes ? Math.min((agora - antes) / 1000, 0.1) : 1 / 60;
  antes = agora;
  for (const f of [...ativos]) if (!f(dt)) ativos.delete(f);
  quadro = ativos.size ? requestAnimationFrame(rodar) : 0;
  if (!quadro) antes = 0;
}

/** Chama `f` a cada quadro da tela enquanto ela devolver true. Todos os movimentos do site dividem o mesmo relógio. */
export function animar(f: (dt: number) => boolean) {
  ativos.add(f);
  quadro ||= requestAnimationFrame(rodar);
}
export function parar(f: (dt: number) => boolean) { ativos.delete(f); }
