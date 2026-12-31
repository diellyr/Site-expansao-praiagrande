/** Quanto do caminho conta para o embalo, em milissegundos. */
const RECENTE = 90;

/**
 * O caminho recente do dedo (ou do mouse), para saber com que embalo ele soltou.
 * Mede o trecho inteiro, e não os dois últimos avisos: quando eles chegam quase juntos, a conta entre os dois dispara.
 */
export class Rastro {
  private pontos: { x: number; y: number; t: number }[] = [];

  comecar(e: PointerEvent) { this.pontos = [{ x: e.clientX, y: e.clientY, t: e.timeStamp }]; }

  seguir(e: PointerEvent) {
    const recentes = this.pontos.filter((p) => e.timeStamp - p.t < RECENTE);
    // Num aparelho lento os avisos são poucos: o anterior vale mesmo que já tenha passado do tempo
    this.pontos = [...(recentes.length ? recentes : this.pontos.slice(-1)), { x: e.clientX, y: e.clientY, t: e.timeStamp }];
  }

  /** Pontos por milissegundo na hora em que solta. Quem parou a mão antes de soltar não dá embalo. */
  soltar(e: PointerEvent): { x: number; y: number } {
    const [a] = this.pontos;
    const parou = !a || e.timeStamp - this.pontos[this.pontos.length - 1].t > RECENTE;
    const t = parou ? 0 : e.timeStamp - a.t;
    return t > 0 ? { x: (e.clientX - a.x) / t, y: (e.clientY - a.y) / t } : { x: 0, y: 0 };
  }
}
