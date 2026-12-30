const FUSO = 'America/Sao_Paulo';
const formato = (opcoes: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, ...opcoes });

const partes = new Intl.DateTimeFormat('en-CA', {
  timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
const semana = formato({ weekday: 'long' });
const semanaCurta = formato({ weekday: 'short' });
const mesLongo = formato({ month: 'long' });
const porExtenso = formato({ day: 'numeric', month: 'long', year: 'numeric' });

export interface DataLocal { ano: number; mes: number; dia: number; hora: number; minuto: number }

/** Quebra um instante em partes no horário de Brasília. */
export function local(instante: string | Date): DataLocal {
  const p: Record<string, string> = {};
  for (const x of partes.formatToParts(new Date(instante))) p[x.type] = x.value;
  return { ano: +p.year, mes: +p.month, dia: +p.day, hora: +p.hour, minuto: +p.minute };
}

export const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const MESES_CURTOS = MESES.map((m) => m.slice(0, 3));

export const diaDaSemana = (i: string | Date) => semana.format(new Date(i));
export const diaDaSemanaCurto = (i: string | Date) => semanaCurta.format(new Date(i)).replace('.', '');
export const mes = (i: string | Date) => mesLongo.format(new Date(i));
export const dataPorExtenso = (i: string | Date) => porExtenso.format(new Date(i));

export function hora(instante: string | Date): string {
  const { hora: h, minuto: m } = local(instante);
  return m ? `${h}h${String(m).padStart(2, '0')}` : `${h}h`;
}

export function faixaDeHorario(inicio: string, fim: string | null): string {
  if (!fim) return hora(inicio);
  return `${hora(inicio)} às ${hora(fim)}`;
}

const DIA_MS = 86_400_000;
const meiaNoite = (d: DataLocal) => Date.UTC(d.ano, d.mes - 1, d.dia);

/** Dias de calendário entre hoje e a data (0 = hoje, 1 = amanhã). */
export function diasAte(instante: string | Date, agora = new Date()): number {
  return Math.round((meiaNoite(local(instante)) - meiaNoite(local(agora))) / DIA_MS);
}

export function contagem(instante: string | Date, agora = new Date()): string {
  const d = diasAte(instante, agora);
  if (d < 0) return 'já aconteceu';
  if (d === 0) return 'é hoje';
  if (d === 1) return 'é amanhã';
  return `faltam ${d} dias`;
}

/** Texto de uma data simples (AAAA-MM-DD), sem conversão de fuso. */
export function dataSimples(data: string): string {
  const [a, m, d] = data.split('-').map(Number);
  return `${d} de ${MESES[m - 1]} de ${a}`;
}

const dois = (n: number) => String(n).padStart(2, '0');

/** O dia da semana de uma data simples (AAAA-MM-DD). */
export const diaDaSemanaSimples = (data: string) => diaDaSemana(`${data}T12:00:00-03:00`);

export const diasNoMes = (ano: number, mes: number) => new Date(Date.UTC(ano, mes, 0)).getUTCDate();

/** A data de um aniversário em um ano (AAAA-MM-DD). Quem é de 29 de fevereiro comemora no dia 28 quando o ano não tem o 29. */
export const aniversarioEm = (ano: number, mes: number, dia: number) => `${ano}-${dois(mes)}-${dois(Math.min(dia, diasNoMes(ano, mes)))}`;

/** Hoje em Brasília, no formato AAAA-MM-DD. */
export function hojeSimples(agora = new Date()): string {
  const d = local(agora);
  return `${d.ano}-${dois(d.mes)}-${dois(d.dia)}`;
}

/** "2027-02-06T19:30" no horário de Brasília, como os campos de data e hora do navegador usam. */
export function paraCampoLocal(instante: string | null | undefined): string {
  if (!instante) return '';
  const d = local(instante);
  return `${d.ano}-${dois(d.mes)}-${dois(d.dia)}T${dois(d.hora)}:${dois(d.minuto)}`;
}

/** Caminho de volta: a hora digitada é sempre a de Brasília, mesmo que o aparelho esteja em outro fuso. */
export function deCampoLocal(texto: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(texto)) return null;
  const alvo = Date.parse(`${texto.slice(0, 16)}:00Z`);
  const p = local(new Date(alvo));
  const desvio = Date.UTC(p.ano, p.mes - 1, p.dia, p.hora, p.minuto) - alvo;
  return new Date(alvo - desvio).toISOString();
}
