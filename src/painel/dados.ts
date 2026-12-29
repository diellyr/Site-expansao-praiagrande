import { useCallback, useEffect, useReducer } from 'react';
import { banco } from './cliente';

export type Linha = Record<string, any> & { id: string };

/** Erro com texto pronto para mostrar na tela. */
export class ErroDeDados extends Error {
  constructor(mensagem: string, readonly codigo = '') { super(mensagem); }
}

const POR_CODIGO: Record<string, string> = {
  '42501': 'O seu acesso não permite fazer isso.',
  '22P02': 'Algum campo tem um valor que não é aceito.',
  '22001': 'Algum texto ficou longo demais.',
  '23502': 'Falta preencher um campo obrigatório.',
  '23503': 'Este item está ligado a outro que não existe mais. Atualize a página e tente de novo.',
  '57014': 'O banco demorou para responder. Tente de novo.',
  PGRST301: 'A sua sessão terminou. Entre de novo.',
  PGRST303: 'A sua sessão terminou. Entre de novo.',
  same_password: 'A senha nova precisa ser diferente da atual.',
  weak_password: 'Esta senha é fraca. Use pelo menos 8 caracteres, com letras e números.',
};
const POR_REGRA: [RegExp, string][] = [
  [/fim_depois_do_inicio/, 'O horário de término precisa ser depois do começo.'],
  [/correta_existe/, 'Marque qual alternativa é a certa.'],
  [/opcoes_check/, 'A pergunta precisa ter de 2 a 6 alternativas.'],
  [/youtube_id/, 'Cole o endereço do vídeo no YouTube.'],
  [/alguem_escalado/, 'Escolha um integrante ou escreva o nome da pessoa.'],
  [/slug_check/, 'O endereço aceita só letras minúsculas, números e hífen.'],
  [/url_check/, 'Confira o endereço do link: ele precisa começar com / ou https://'],
  [/slug_key/, 'Já existe um item com este endereço. Mude o endereço e salve de novo.'],
  [/integrante_id_key/, 'Este integrante já está ligado a outro acesso.'],
  [/grupo_membros_pkey/, 'Esta pessoa já está no grupo.'],
];

interface ErroCru { code?: string; message?: string; details?: string | null; status?: number }

export function traduzirErro(e: ErroCru | null | undefined): ErroDeDados {
  if (e instanceof ErroDeDados) return e;
  const codigo = e?.code ?? '';
  const texto = `${e?.message ?? ''} ${e?.details ?? ''}`;
  if (codigo === 'P0001' && e?.message) return new ErroDeDados(e.message, codigo);
  const regra = POR_REGRA.find(([r]) => r.test(texto));
  if (regra) return new ErroDeDados(regra[1], codigo);
  if (POR_CODIGO[codigo]) return new ErroDeDados(POR_CODIGO[codigo], codigo);
  if (codigo === '23505') return new ErroDeDados('Já existe um item igual a este.', codigo);
  if (codigo === '23514') return new ErroDeDados('Algum campo não foi preenchido do jeito certo.', codigo);
  if (/fetch|network|load failed/i.test(texto)) return new ErroDeDados('Sem conexão. Confira a sua internet e tente de novo.', 'rede');
  console.error('Erro do banco:', e);
  return new ErroDeDados('Não consegui concluir agora. Tente de novo em alguns instantes.', codigo);
}

type Consulta = ReturnType<ReturnType<typeof banco.from>['select']>;
export interface Opcoes {
  campos?: string;
  ordem?: [string, boolean][];
  filtro?: (q: Consulta) => Consulta;
  limite?: number;
}

const PAGINA = 1000;

export async function listar<T = Linha>(tabela: string, { campos = '*', ordem = [], filtro, limite }: Opcoes = {}): Promise<T[]> {
  const tudo: T[] = [];
  for (let inicio = 0; ; inicio += PAGINA) {
    let q = banco.from(tabela).select(campos) as Consulta;
    if (filtro) q = filtro(q);
    for (const [coluna, crescente] of ordem) q = q.order(coluna, { ascending: crescente }) as Consulta;
    const { data, error } = await q.range(inicio, inicio + Math.min(limite ?? PAGINA, PAGINA) - 1);
    if (error) throw traduzirErro(error);
    tudo.push(...(data as T[]));
    if (limite || (data as T[]).length < PAGINA) return tudo;
  }
}

export async function obter<T = Linha>(tabela: string, id: string, campos = '*'): Promise<T | null> {
  const { data, error } = await banco.from(tabela).select(campos).eq('id', id).maybeSingle();
  if (error) throw traduzirErro(error);
  return data as T | null;
}

export async function criar(tabela: string, valores: Record<string, unknown> | Record<string, unknown>[]): Promise<Linha[]> {
  const { data, error } = await banco.from(tabela).insert(valores as never).select();
  if (error) throw traduzirErro(error);
  mudou(tabela);
  return data as unknown as Linha[];
}

/** `de` é o atualizado_em que estava na tela: se outra pessoa salvou nesse meio tempo, nada é gravado. */
export async function alterar(tabela: string, id: string, valores: Record<string, unknown>, de?: string): Promise<Linha> {
  let q = banco.from(tabela).update(valores as never).eq('id', id);
  if (de) q = q.eq('atualizado_em', de);
  const { data, error } = await q.select();
  if (error) throw traduzirErro(error);
  const linha = (data as unknown as Linha[])[0];
  if (!linha) {
    const atual = de ? await obter(tabela, id) : null;
    if (atual && atual.atualizado_em !== de) throw new ErroDeDados('Outra pessoa mudou este item enquanto você editava.', 'conflito');
    throw new ErroDeDados('O seu acesso não permite mudar este item, ou ele foi excluído.', 'negado');
  }
  mudou(tabela);
  return linha;
}

export async function excluir(tabela: string, id: string): Promise<void> {
  const { data, error } = await banco.from(tabela).delete().eq('id', id).select('id');
  if (error) throw traduzirErro(error);
  if (!data?.length) throw new ErroDeDados('O seu acesso não permite excluir este item, ou ele já foi excluído.', 'negado');
  mudou(tabela);
}

export async function rpc<T>(funcao: string, parametros: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await banco.rpc(funcao, parametros as never);
  if (error) throw traduzirErro(error);
  return data as T;
}

export async function ordenar(tabela: string, ids: string[]): Promise<void> {
  await rpc('ordenar', { p_tabela: tabela, p_ids: ids });
  mudou(tabela);
}

/** Contas do painel: passa pela função que confere se quem pede é administrador. */
export async function contas<T>(acao: string, dados: Record<string, unknown>): Promise<T> {
  const { data, error } = await banco.functions.invoke('usuarios', { body: { acao, ...dados } });
  if (error) {
    const resposta = (error as { context?: Response }).context;
    const corpo = resposta instanceof Response ? await resposta.json().catch(() => null) : null;
    throw new ErroDeDados(corpo?.erro ?? 'Não consegui concluir agora. Confira a sua internet e tente de novo.');
  }
  mudou('perfis', 'integrantes', 'solicitacoes_acesso');
  return data as T;
}

// ---------------------------------------------------------------- memória das listas

interface Guardado { dados?: unknown; erro?: ErroDeDados; velho: boolean; buscando?: Promise<void>; ouvintes: Set<() => void>; buscar?: () => Promise<unknown> }
const memoria = new Map<string, Guardado>();

function pegar(chave: string): Guardado {
  let g = memoria.get(chave);
  if (!g) memoria.set(chave, (g = { velho: true, ouvintes: new Set() }));
  return g;
}

function carregar(chave: string) {
  const g = pegar(chave);
  if (g.buscando || !g.buscar) return;
  g.velho = false;
  g.buscando = g.buscar()
    .then((dados) => { g.dados = dados; g.erro = undefined; })
    .catch((e) => { g.erro = traduzirErro(e); })
    .finally(() => {
      g.buscando = undefined;
      g.ouvintes.forEach((f) => f());
      if (g.velho && g.ouvintes.size) carregar(chave);
    });
}

/** Marca como antigas as listas destas tabelas e busca de novo as que estão na tela. */
export function invalidar(...tabelas: string[]) {
  for (const [chave, g] of memoria) {
    if (tabelas.length && !tabelas.some((t) => chave === t || chave.startsWith(`${t}:`))) continue;
    g.velho = true;
    if (g.ouvintes.size) carregar(chave);
  }
}

const NO_SITE = new Set(['paginas', 'menu_itens', 'versiculos', 'congregacoes', 'integrantes', 'departamentos', 'departamento_equipe', 'eventos', 'albuns', 'album_fotos', 'videos', 'estudos', 'quiz_perguntas', 'configuracoes', 'testemunhos', 'ideias', 'avisos', 'midias']);
let aviso: ReturnType<typeof setTimeout> | undefined;

/** Pede ao site que busque o conteúdo novo. Várias gravações seguidas viram um pedido só. */
function avisarSite() {
  clearTimeout(aviso);
  aviso = setTimeout(() => { fetch('/api/atualizar', { method: 'POST' }).catch(() => {}); }, 600);
}

/** Depois de gravar: renova as listas da tela e avisa o site que há conteúdo novo. */
export function mudou(...tabelas: string[]) {
  invalidar(...tabelas, 'resumo');
  if (tabelas.some((t) => NO_SITE.has(t))) avisarSite();
}

/** Desfaz um registro do histórico. Pode mexer em várias tabelas, então tudo se renova. */
export async function desfazer(registro: number | string) {
  await rpc('desfazer', { p_id: registro });
  invalidar();
  avisarSite();
}

export interface Resposta<T> { dados: T | undefined; erro: ErroDeDados | undefined; carregando: boolean; recarregar: () => void }

/** Lê uma lista e mantém a tela em dia quando ela muda. A chave começa sempre com o nome da tabela. */
export function usarDados<T>(chave: string | null, buscar: () => Promise<T>): Resposta<T> {
  const [, redesenhar] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    if (!chave) return;
    const g = pegar(chave);
    g.buscar = buscar;
    g.ouvintes.add(redesenhar);
    if (g.velho || (g.dados === undefined && !g.erro)) { carregar(chave); redesenhar(); }
    return () => { g.ouvintes.delete(redesenhar); };
    // A função de busca pode mudar a cada desenho; quem identifica a consulta é a chave.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave]);
  const recarregar = useCallback(() => { if (chave) { pegar(chave).velho = true; carregar(chave); redesenhar(); } }, [chave]);
  const g = chave ? memoria.get(chave) : undefined;
  return { dados: g?.dados as T | undefined, erro: g?.dados === undefined ? g?.erro : undefined, carregando: Boolean(chave) && g?.dados === undefined && !g?.erro, recarregar };
}

/** Lista completa de uma tabela pequena, usada para escolher itens ligados. */
export function usarTabela(tabela: string | null, ordem: [string, boolean][] = [['ordem', true]]): Linha[] | undefined {
  return usarDados(tabela, () => listar(tabela!, { ordem })).dados;
}

// Quem deixa o painel aberto e volta depois encontra tudo atualizado.
let escondidoDesde = 0;
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) escondidoDesde = Date.now();
    else if (escondidoDesde && Date.now() - escondidoDesde > 90_000) invalidar();
  });
}
