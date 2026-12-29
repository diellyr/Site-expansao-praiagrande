import type { Pergunta } from './tipos';

export interface ConfigQuiz {
  jogo: string;
  intro: string;
  tempo: number;
  pontos_facil: number;
  pontos_dificil: number;
  times: string[];
  som: boolean;
}

export interface Jogada { time: number; escolha: number | null; acertou: boolean }

export interface Partida {
  modo: 'times' | 'solo';
  times: string[];
  /** Segundos por pergunta; zero significa sem limite. */
  tempo: number;
  vez: number;
  rodada: number;
  jogadas: Record<string, Jogada>;
  /** Perguntas sorteadas, usadas só por quem joga sozinho. */
  fila: string[];
  semente: number;
  fim: boolean;
}

/** Gerador simples e repetível: a mesma semente dá sempre a mesma ordem. */
function sorteio(semente: number) {
  let a = semente >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function embaralhar<T>(lista: T[], semente: number): T[] {
  const r = sorteio(semente);
  const copia = [...lista];
  for (let i = copia.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [copia[i], copia[j]] = [copia[j], copia[i]];
  }
  return copia;
}

const numeroDe = (texto: string) => [...texto].reduce((n, c) => (Math.imul(n, 31) + c.charCodeAt(0)) | 0, 7);

/** Em que ordem as alternativas aparecem. Muda a cada partida, mas não durante ela. */
export const ordemDasOpcoes = (p: Pergunta, semente: number) => embaralhar(p.opcoes.map((_, i) => i), numeroDe(p.id) ^ semente);

export const pontosDe = (p: Pergunta, c: ConfigQuiz) => (p.nivel === 'dificil' ? c.pontos_dificil : c.pontos_facil);

export function novaPartida(opcoes: Pick<Partida, 'modo' | 'times' | 'tempo'> & { fila?: string[] }, semente = Date.now()): Partida {
  return { modo: opcoes.modo, times: opcoes.times, tempo: opcoes.tempo, fila: opcoes.fila ?? [], vez: 0, rodada: 1, jogadas: {}, semente, fim: false };
}

/** Registra a resposta. Cada pergunta vale uma única tentativa. */
export function responder(j: Partida, p: Pergunta, escolha: number | null): Partida {
  if (j.jogadas[p.id]) return j;
  return { ...j, jogadas: { ...j.jogadas, [p.id]: { time: j.vez, escolha, acertou: escolha === p.correta } } };
}

/** Passa a vez. A rodada muda quando todos os times já jogaram. */
export function passarVez(j: Partida, total: number): Partida {
  const vez = (j.vez + 1) % j.times.length;
  const alvo = j.modo === 'solo' ? j.fila.length : total;
  return { ...j, vez, rodada: vez === 0 ? j.rodada + 1 : j.rodada, fim: Object.keys(j.jogadas).length >= alvo };
}

export interface Colocacao { time: number; nome: string; pontos: number; acertos: number; respostas: number; lugar: number }

/** Placar em ordem. Quem empata em pontos divide o mesmo lugar. */
export function classificar(j: Partida, perguntas: Pergunta[], c: ConfigQuiz): Colocacao[] {
  const porId = new Map(perguntas.map((p) => [p.id, p]));
  const linhas = j.times.map((nome, time) => ({ time, nome, pontos: 0, acertos: 0, respostas: 0, lugar: 0 }));
  for (const [id, jogada] of Object.entries(j.jogadas)) {
    const p = porId.get(id);
    const linha = linhas[jogada.time];
    if (!p || !linha) continue;
    linha.respostas++;
    if (jogada.acertou) { linha.acertos++; linha.pontos += pontosDe(p, c); }
  }
  const valores = [...new Set(linhas.map((l) => l.pontos))].sort((a, b) => b - a);
  for (const l of linhas) l.lugar = valores.indexOf(l.pontos) + 1;
  return linhas.sort((a, b) => a.lugar - b.lugar || a.time - b.time);
}
