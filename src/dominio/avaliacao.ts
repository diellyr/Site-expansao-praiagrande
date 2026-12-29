export interface PerguntaAvaliacao { id: string; tipo: 'sim_nao' | 'escala' | 'alerta'; peso: number; inverso?: boolean; texto: string; pontas?: [string, string] }
export interface Secao { numeral: string; titulo: string; subtitulo: string; versiculo: string; referencia: string; frase: string; intro: string; alertas: boolean; perguntas: PerguntaAvaliacao[] }
export interface CampoPerfil { id: string; rotulo: string; opcoes?: string[]; escala?: boolean }
export interface FaixaResultado { chave: 'verde' | 'laranja' | 'vermelho'; minimo: number; rotulo: string; diagnostico: string; conselho: string }
export interface ConteudoAvaliacao {
  capa: { titulo: string; texto: string; frase: string };
  nota: string;
  perfil: CampoPerfil[];
  secoes: Secao[];
  penalidade_aceitar: number;
  penalidade_relevar: number;
  resultados: FaixaResultado[];
  nota_idade: string;
  nota_financeira: string;
  frases: string[];
}

/** Sim e não viram 1 e 0; escalas vão de 0 a 5; alertas guardam a escolha. */
export type Resposta = number | 'grave' | 'relevar' | 'aceitar';
export type Respostas = Record<string, Resposta>;
export type Perfil = Record<string, string>;

export interface Resultado {
  nota: number;
  faixa: FaixaResultado;
  secoes: { titulo: string; numeral: string; parte: number }[];
  fortes: string[];
  fracas: string[];
  alertas: { texto: string; aceito: boolean }[];
  observacoes: string[];
}

function pontuar(q: PerguntaAvaliacao, r: Resposta | undefined, c: ConteudoAvaliacao): { ganho: number; perda: number } {
  if (r === undefined) return { ganho: 0, perda: 0 };
  if (q.tipo === 'alerta') {
    if (r === 'grave') return { ganho: q.peso, perda: 0 };
    if (r === 'relevar') return { ganho: q.peso * 0.3, perda: c.penalidade_relevar };
    return { ganho: 0, perda: c.penalidade_aceitar };
  }
  const maximo = q.tipo === 'escala' ? 5 : 1;
  const parte = Number(r) / maximo;
  return { ganho: q.peso * (q.inverso ? 1 - parte : parte), perda: 0 };
}

export function calcular(c: ConteudoAvaliacao, respostas: Respostas, perfil: Perfil): Resultado {
  let ganhoTotal = 0;
  let perdaTotal = 0;
  let pesoTotal = 0;
  const alertas: Resultado['alertas'] = [];
  const secoes = c.secoes.map((s) => {
    let ganho = 0;
    let perda = 0;
    let peso = 0;
    for (const q of s.perguntas) {
      const p = pontuar(q, respostas[q.id], c);
      ganho += p.ganho;
      perda += p.perda;
      peso += q.peso;
      if (respostas[q.id] === 'relevar' || respostas[q.id] === 'aceitar') alertas.push({ texto: q.texto, aceito: respostas[q.id] === 'aceitar' });
    }
    ganhoTotal += ganho;
    perdaTotal += perda;
    pesoTotal += peso;
    return { titulo: s.titulo, numeral: s.numeral, parte: peso ? Math.max(0, Math.round(((ganho - perda) / peso) * 1000) / 1000) : 0 };
  });
  // Os pesos somam 100 no texto original; a conta continua certa se alguém mudar as perguntas no painel.
  const base = pesoTotal ? (ganhoTotal / pesoTotal) * 100 : 0;
  const nota = Math.min(100, Math.max(0, Math.round(base - perdaTotal)));
  const faixa = [...c.resultados].sort((a, b) => b.minimo - a.minimo).find((r) => nota >= r.minimo) ?? c.resultados[c.resultados.length - 1];
  const observacoes: string[] = [];
  const idade = Number(perfil.idade);
  if (idade > 0 && idade < 16 && c.nota_idade) observacoes.push(c.nota_idade);
  if (faixa.chave === 'verde' && perfil.indep === 'Não' && c.nota_financeira) observacoes.push(c.nota_financeira);
  return {
    nota,
    faixa,
    secoes,
    fortes: secoes.filter((s) => s.parte >= 0.8).map((s) => s.titulo),
    fracas: secoes.filter((s) => s.parte < 0.6).map((s) => s.titulo),
    alertas,
    observacoes,
  };
}
