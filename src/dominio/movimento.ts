/**
 * Como o site se mexe e como mostra as fotos e os vídeos. Quem escolhe é um administrador, em Fotos e transições, no painel.
 * A escolha fica em configuracoes.dados.movimento. Todo valor passa por lista fechada: o que não existe vira o recomendado.
 */
export const FORCAS = ['marcante', 'discreto', 'parado'] as const;
/** Como fotos e vídeos aparecem quando a rolagem chega neles. */
export const ENTRADAS = ['cortina', 'aproximar', 'subir', 'dissolver', 'nenhuma'] as const;
/** Como uma foto dá lugar à outra: na foto ampliada, no carrossel e no destaque. */
export const TROCAS = ['deslizar', 'dissolver', 'aproximar', 'cortina', 'nenhuma'] as const;
export const MODOS_DE_FOTOS = ['mosaico', 'linhas', 'editorial', 'quadrados', 'retratos', 'carrossel', 'faixa', 'destaque'] as const;
export const MODOS_DE_VIDEOS = ['grade', 'linhas', 'carrossel', 'faixa', 'destaque'] as const;
/** Como passam as fotos de "Integrantes e departamentos", na página inicial. */
export const MODOS_DE_ROSTOS = ['esquerda', 'direita', 'duas', 'centro', 'passo', 'lugar', 'rolagem', 'parada'] as const;
export const RITMOS = ['devagar', 'medio', 'rapido'] as const;
export const TAMANHOS = ['pequeno', 'medio', 'grande'] as const;
/** De quem são as fotos: só das equipes dos departamentos ou de todos os integrantes. */
export const QUEM_APARECE = ['equipes', 'todos'] as const;

export type Forca = (typeof FORCAS)[number];
export type Entrada = (typeof ENTRADAS)[number];
export type Troca = (typeof TROCAS)[number];
export type ModoDeFotos = (typeof MODOS_DE_FOTOS)[number];
export type ModoDeVideos = (typeof MODOS_DE_VIDEOS)[number];
export type ModoDeRostos = (typeof MODOS_DE_ROSTOS)[number];
export type Ritmo = (typeof RITMOS)[number];
export type Tamanho = (typeof TAMANHOS)[number];
export type QuemAparece = (typeof QUEM_APARECE)[number];

/** Um jeito de mostrar e quantos cabem por linha no computador. */
export interface Mostra<M extends string> { modo: M; linha: number }

/** Menor, maior e recomendado por linha. O jeito que não está aqui não tem essa escolha. */
export type Limites<M extends string> = Partial<Record<M, readonly [menor: number, maior: number, recomendado: number]>>;
export const FOTOS_POR_LINHA: Limites<ModoDeFotos> = { mosaico: [2, 6, 4], linhas: [2, 4, 3], quadrados: [2, 6, 4], retratos: [2, 6, 4], faixa: [1, 5, 3] };
export const VIDEOS_POR_LINHA: Limites<ModoDeVideos> = { linhas: [2, 3, 3], faixa: [1, 4, 2] };

/** Estes mostram uma foto ou um vídeo por vez e podem passar sozinhos. */
export const UM_POR_VEZ: readonly string[] = ['carrossel', 'destaque'];
/** Nestes, as fotos só andam quando alguém mexe: não há velocidade para escolher nem o que pausar. */
export const SEM_RITMO: readonly ModoDeRostos[] = ['rolagem', 'parada'];

/** A fileira de fotos de "Integrantes e departamentos". */
export interface Rostos {
  modo: ModoDeRostos;
  ritmo: Ritmo;
  /** Só em "trocar no lugar". As outras fotos do site seguem a `troca` de Movimento. */
  troca: Troca;
  tamanho: Tamanho;
  quem: QuemAparece;
}

export interface Movimento {
  forca: Forca;
  entrada: Entrada;
  troca: Troca;
  fotos: Mostra<ModoDeFotos>;
  videos: Mostra<ModoDeVideos>;
  rostos: Rostos;
  /** Carrossel e destaque passam sozinhos, com botão de pausar. */
  sozinho: boolean;
  /** Álbuns com um jeito só deles, pelo id. */
  albuns: Record<string, Mostra<ModoDeFotos>>;
}

export const RECOMENDADO: Movimento = {
  forca: 'marcante', entrada: 'cortina', troca: 'deslizar',
  fotos: { modo: 'mosaico', linha: 4 }, videos: { modo: 'grade', linha: 1 },
  rostos: { modo: 'esquerda', ritmo: 'medio', troca: 'cortina', tamanho: 'medio', quem: 'equipes' },
  sozinho: false, albuns: {},
};

const ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const daLista = <T extends string>(lista: readonly T[], v: unknown, senao: T): T => (lista.includes(v as T) ? (v as T) : senao);
const objeto = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

/** Quantos por linha, dentro do que aquele jeito aceita. */
export function ajustarLinha<M extends string>(modo: M, linha: unknown, limites: Limites<M>): number {
  const l = limites[modo];
  if (!l) return 1;
  return Number.isInteger(linha) && (linha as number) >= l[0] && (linha as number) <= l[1] ? (linha as number) : l[2];
}

function lerMostra<M extends string>(v: unknown, modos: readonly M[], limites: Limites<M>, senao: Mostra<M>): Mostra<M> {
  const m = objeto(v);
  if (!modos.includes(m.modo as M)) return senao;
  return { modo: m.modo as M, linha: ajustarLinha(m.modo as M, m.linha, limites) };
}

function lerRostos(v: unknown): Rostos {
  const r = objeto(v);
  const { modo, ritmo, troca, tamanho, quem } = RECOMENDADO.rostos;
  return {
    modo: daLista(MODOS_DE_ROSTOS, r.modo, modo),
    ritmo: daLista(RITMOS, r.ritmo, ritmo),
    troca: daLista(TROCAS, r.troca, troca),
    tamanho: daLista(TAMANHOS, r.tamanho, tamanho),
    quem: daLista(QUEM_APARECE, r.quem, quem),
  };
}

/** O que está guardado (ou veio da prévia do painel), completo e só com valores que existem. */
export function lerMovimento(v: unknown): Movimento {
  const m = objeto(v);
  const albuns: Movimento['albuns'] = {};
  for (const [id, jeito] of Object.entries(objeto(m.albuns))) {
    if (ID.test(id) && MODOS_DE_FOTOS.includes(objeto(jeito).modo as ModoDeFotos)) albuns[id] = lerMostra(jeito, MODOS_DE_FOTOS, FOTOS_POR_LINHA, RECOMENDADO.fotos);
  }
  return {
    forca: daLista(FORCAS, m.forca, RECOMENDADO.forca),
    entrada: daLista(ENTRADAS, m.entrada, RECOMENDADO.entrada),
    troca: daLista(TROCAS, m.troca, RECOMENDADO.troca),
    fotos: lerMostra(m.fotos, MODOS_DE_FOTOS, FOTOS_POR_LINHA, RECOMENDADO.fotos),
    videos: lerMostra(m.videos, MODOS_DE_VIDEOS, VIDEOS_POR_LINHA, RECOMENDADO.videos),
    rostos: lerRostos(m.rostos),
    sozinho: m.sozinho === true,
    albuns,
  };
}

/** O jeito de uma galeria: o que foi escolhido nela, o do álbum ou, sem nenhum, o que vale para o site. */
export function mostraDeFotos(m: Movimento, { album, modo }: { album?: string; modo?: unknown } = {}): Mostra<ModoDeFotos> {
  if (MODOS_DE_FOTOS.includes(modo as ModoDeFotos)) return { modo: modo as ModoDeFotos, linha: ajustarLinha(modo as ModoDeFotos, modo === m.fotos.modo ? m.fotos.linha : undefined, FOTOS_POR_LINHA) };
  return (album && m.albuns[album]) || m.fotos;
}
