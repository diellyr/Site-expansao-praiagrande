/** Largura aproximada de um texto na letra dos títulos (Archivo larga), em múltiplos do tamanho da letra. */
export function larguraDoTitulo(texto: string): number {
  let soma = 0;
  for (const c of texto.normalize('NFD').replace(/\p{M}/gu, '')) {
    if (/\s/.test(c)) soma += 0.25;
    else if (/[ijlI.,:;!'|]/.test(c)) soma += 0.33;
    else if (/[frt\-()"]/.test(c)) soma += 0.47;
    else if (/[mwMW]/.test(c)) soma += 1.14;
    else soma += /[A-Z]/.test(c) ? 0.92 : 0.76;
  }
  return soma;
}

/** A maior palavra do título. Vai para --palavra no CSS, que diminui a letra até ela caber na tela. */
export function maiorPalavra(texto: string, minimo = 4): string {
  return Math.max(minimo, ...texto.split(/\s+/).map(larguraDoTitulo)).toFixed(2);
}
