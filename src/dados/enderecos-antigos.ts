/** Endereços do site anterior (Wix) que continuam funcionando, para links já compartilhados. */
const FIXOS: Record<string, string> = {
  '/home': '/',
  '/quemsomos': '/quem-somos',
  '/calendáriodeeventos': '/eventos/calendario',
  '/calendariodeeventos': '/eventos/calendario',
  '/congregações': '/congregacoes',
  '/team': '/integrantes',
  '/vídeos': '/videos',
  '/enquetebiblica': '/aprendizado/enquete-daniel',
  '/quemsoueu': '/aprendizado/quem-e-voce',
  '/quiz-quem-sou-eu': '/aprendizado/quiz-quem-sou-eu',
  '/tabela-namoro-cristão': '/aprendizado/namoro-cristao',
  '/tabela-namoro-cristao': '/aprendizado/namoro-cristao',
  '/adore': '/departamentos/adore',
  '/conselheiros': '/departamentos/conselheiros',
  '/blog': '/testemunhos',
  '/schedule': '/eventos',
  '/groups': '/painel/grupos',
  '/members': '/painel',
  '/escalas': '/painel/escalas',
  '/login': '/entrar',
};
const PREFIXOS: [string, (resto: string) => string][] = [
  ['/event-details/', (s) => `/eventos/${s.replace('anhaguera', 'anhanguera').replace('jenjum', 'jejum')}`],
  ['/team/', () => '/integrantes'],
  ['/post/', () => '/testemunhos'],
  ['/groups/', () => '/painel/grupos'],
  ['/profile/', () => '/painel'],
];

export function destinoAntigo(caminho: string): string | null {
  let c = caminho;
  try { c = decodeURIComponent(caminho); } catch { /* endereço malformado: segue como veio */ }
  c = c.normalize('NFC').toLowerCase().replace(/(.)\/$/, '$1');
  if (FIXOS[c]) return FIXOS[c];
  for (const [p, destino] of PREFIXOS) if (c.startsWith(p) && c.length > p.length) return destino(c.slice(p.length));
  return null;
}
