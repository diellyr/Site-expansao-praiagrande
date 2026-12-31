import type { ModoDeFotos, Mostra } from './movimento';
import { repartirEmLinhas } from './linhas';

/** Contas de lugar e tamanho de cada foto, feitas no servidor: a página já chega montada, sem pular quando os scripts começam. */

/** Tamanhos de tela: celular, tablet, computador e tela larga. Os cortes estão em GradeFotos.astro. */
const ALVOS = [1.7, 3, 3.9, 5];

/** Lugar de um item na linha: a parte da largura, a proporção do quadro e os vãos da linha. */
export interface Casa { parte: number; r: number; vaos: number }

/** Mosaico sem corte: cada linha soma perto do alvo. `linha` diz quantas fotos por linha, em média, no computador. */
export function mosaico(proporcoes: number[], linha: number): Casa[][] {
  return ALVOS.map((alvo, tela) => {
    // No celular a tela é estreita: a densidade muda metade do que muda no computador
    const fator = tela === 0 ? Math.sqrt(linha / 4) : linha / 4;
    return repartirEmLinhas(proporcoes, alvo * fator).map((l, i) => ({ ...l, r: proporcoes[i] }));
  });
}

/** Reparte n itens em linhas de até `cabem`, sem deixar um sozinho no fim. */
function emLinhasIguais(n: number, cabem: number): number[] {
  const linhas = Math.ceil(n / cabem);
  return Array.from({ length: linhas }, (_, k) => Math.floor(n / linhas) + (k < n % linhas ? 1 : 0));
}

/** Parte da linha que o item aberto ocupa quando ela tem 1, 2, 3 ou 4 itens. scripts/galeria.ts abre um pouco mais que isto no item apontado. */
const ABERTO = [1, 1, 0.62, 0.46, 0.4];

/** Linhas em destaque: linhas da mesma altura, com um item aberto e os outros fechados. O aberto é o mais deitado da linha. */
export function emDestaque(proporcoes: number[], linha: number): Casa[][] {
  const telas = [Math.min(linha, 2), Math.min(linha, 3), linha, linha];
  /** Largura da linha dividida pela altura dela, para 1, 2, 3 e 4 itens. */
  const forma = [[0, 1.5, 1.5], [0, 2, 2.1, 2.3], [0, 2.2, 2.2, 2.5, 3], [0, 2.4, 2.4, 2.8, 3.3]];
  return telas.map((cabem, tela) => {
    let i = 0;
    return emLinhasIguais(proporcoes.length, cabem).flatMap((n, k) => {
      const desta = proporcoes.slice(i, i + n);
      i += n;
      const maior = Math.max(...desta);
      const iguais = desta.flatMap((r, j) => (r > maior - 0.05 ? [j] : []));
      // Fotos parecidas: o aberto muda de lugar a cada linha
      const aberto = iguais[k % iguais.length];
      return desta.map((_, j) => {
        const parte = n === 1 ? 1 : j === aberto ? ABERTO[n] : (1 - ABERTO[n]) / (n - 1);
        return { parte, r: parte * forma[tela][n], vaos: n - 1 };
      });
    });
  });
}

/** Um lugar na grade de 12 colunas: colunas e linhas ocupadas. */
interface Peca { colunas: number; linhas: number; inicio?: number }

/**
 * Editorial, como numa revista: o tamanho de cada foto segue a forma dela, e as composições se alternam.
 * Devolve as peças do computador (12 colunas) e do celular (2 colunas).
 */
export function editorial(proporcoes: number[]): { larga: Peca[]; estreita: Peca[] } {
  const emPe = proporcoes.map((r) => r < 1);
  const larga: Peca[] = [];
  let vez = 0;
  for (let i = 0; i < emPe.length; vez += 1) {
    const faltam = emPe.length - i;
    const [a, b, c] = emPe.slice(i, i + 3);
    const invertida = vez % 2 === 1;
    if (faltam === 1) { larga.push({ colunas: 12, linhas: a ? 4 : 3 }); i += 1; continue; }
    const tres = faltam >= 3 && faltam !== 4;
    const pes = tres ? [a, b, c].filter(Boolean).length : -1;
    if (pes === 0) {
      // Uma grande e duas pequenas empilhadas, ora de um lado, ora do outro
      larga.push(...(invertida ? [{ colunas: 4, linhas: 1, inicio: 1 }, { colunas: 8, linhas: 2, inicio: 5 }, { colunas: 4, linhas: 1, inicio: 1 }] : [{ colunas: 8, linhas: 2, inicio: 1 }, { colunas: 4, linhas: 1, inicio: 9 }, { colunas: 4, linhas: 1, inicio: 9 }]));
      i += 3;
    } else if (pes === 2) {
      larga.push(...[a, b, c].map((p) => ({ colunas: p ? 3 : 6, linhas: 2 })));
      i += 3;
    } else if (pes === 3) {
      larga.push(...[4, 4, 4].map((colunas) => ({ colunas, linhas: 2 })));
      i += 3;
    } else {
      // Duas lado a lado, cada uma na medida da sua forma
      const colunas = a === b ? (a ? [6, 6] : invertida ? [5, 7] : [7, 5]) : a ? [4, 8] : [8, 4];
      larga.push(...colunas.map((n) => ({ colunas: n, linhas: a && b ? 3 : 2 })));
      i += 2;
    }
  }
  const estreita: Peca[] = [];
  for (let i = 0; i < emPe.length; i += 1) {
    if (emPe[i] && emPe[i + 1]) { estreita.push({ colunas: 1, linhas: 1 }, { colunas: 1, linhas: 1 }); i += 1; } else estreita.push({ colunas: 2, linhas: 1 });
  }
  return { larga, estreita };
}

/** Proporção do quadro nos jeitos em que todos os quadros são iguais. */
export const QUADRO: Partial<Record<ModoDeFotos, number>> = { quadrados: 1, retratos: 3 / 4 };

/** Fotos por linha no celular, a partir das escolhidas para o computador. */
export const linhaNoCelular = ({ modo, linha }: Mostra<string>) => (modo === 'quadrados' && linha >= 4 ? 3 : 2);
