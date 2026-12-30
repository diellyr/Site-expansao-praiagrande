/** Largura aproximada de um texto na letra dos títulos (Archivo 720, letras juntas), em múltiplos do tamanho da letra. */
export function larguraDoTitulo(texto: string): number {
  let soma = 0;
  for (const c of texto.normalize('NFD').replace(/\p{M}/gu, '')) {
    if (/\s/.test(c)) soma += 0.15;
    else if (/[ijlI.,:;!'|]/.test(c)) soma += 0.27;
    else if (/[frt\-()"]/.test(c)) soma += 0.35;
    else if (/[mwMW]/.test(c)) soma += 0.88;
    else soma += /[A-Z]/.test(c) ? 0.72 : 0.57;
  }
  return soma;
}

/** A maior palavra do título. Vai para --palavra no CSS, que diminui a letra até ela caber na tela. */
export function maiorPalavra(texto: string, minimo = 4): string {
  return Math.max(minimo, ...texto.split(/\s+/).map(larguraDoTitulo)).toFixed(2);
}
