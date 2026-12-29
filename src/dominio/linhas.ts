export interface Lugar {
  /** Parte da largura da linha que a foto ocupa, de 0 a 1. */
  parte: number;
  /** Quantos vãos existem entre as fotos da mesma linha. */
  vaos: number;
}

/**
 * Reparte fotos em linhas que ocupam a largura toda, com alturas parecidas e sem mudar a ordem.
 * `alvo` é a soma das proporções (largura / altura) desejada por linha: quanto maior, mais baixas as fotos.
 */
export function repartirEmLinhas(proporcoes: number[], alvo: number): Lugar[] {
  const n = proporcoes.length;
  const custo = [0, ...Array<number>(n).fill(Infinity)];
  const inicio = Array<number>(n + 1).fill(0);
  for (let fim = 1; fim <= n; fim += 1) {
    let soma = 0;
    for (let i = fim - 1; i >= 0; i -= 1) {
      soma += proporcoes[i];
      const total = custo[i] + Math.log(soma / alvo) ** 2;
      if (total < custo[fim]) { custo[fim] = total; inicio[fim] = i; }
      if (soma > alvo * 2.5) break;
    }
  }
  const lugares: Lugar[] = [];
  for (let fim = n; fim > 0; fim = inicio[fim]) {
    const linha = proporcoes.slice(inicio[fim], fim);
    // Poucas fotos para encher a linha: não estica além de uma altura razoável.
    const soma = Math.max(linha.reduce((a, b) => a + b, 0), alvo * 0.6);
    lugares.unshift(...linha.map((p) => ({ parte: p / soma, vaos: linha.length - 1 })));
  }
  return lugares;
}
