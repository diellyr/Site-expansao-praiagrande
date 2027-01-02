import type { Bloco } from '../../dominio/tipos';
import { BLOCOS } from '../blocos';
import type { Linha } from '../dados';
import { idYoutube } from '../../dominio/youtube';
import { faltaNaVista } from '../../dominio/vista';

export type Valores = Record<string, any>;
export type Escolha = [valor: string, nome: string, explicacao?: string];

interface Base {
  /** Coluna da tabela. Com ponto, entra no JSON: "conteudo.capa_titulo". */
  nome: string;
  rotulo: string;
  ajuda?: string;
  obrigatorio?: boolean;
  quando?: (v: Valores) => boolean;
  largura?: 'meia' | 'terco';
}

export type Campo = Base & (
  | { tipo: 'texto'; max?: number; exemplo?: string; modo?: 'email' | 'tel' }
  | { tipo: 'paragrafo'; linhas?: number; max?: number; exemplo?: string }
  | { tipo: 'rico'; linhas?: number }
  | { tipo: 'numero'; minimo?: number; maximo?: number; sufixo?: string }
  | { tipo: 'data' }
  | { tipo: 'datahora' }
  | { tipo: 'sim_nao' }
  | { tipo: 'escolha'; opcoes: Escolha[] }
  | { tipo: 'cor' }
  | { tipo: 'relacao'; tabela: string; vazio: string; nomeDe?: (l: Linha) => string; filtro?: (l: Linha, v: Valores) => boolean; ordem?: [string, boolean][] }
  | { tipo: 'imagem' }
  | { tipo: 'imagens' }
  | { tipo: 'arquivo'; midia: 'imagem' | 'audio' | 'video' }
  | { tipo: 'anexo' }
  | { tipo: 'endereco'; prefixo: string; de: (v: Valores) => string }
  | { tipo: 'link'; exemplo?: string; externo?: boolean }
  | { tipo: 'youtube' }
  | { tipo: 'vista' }
  | { tipo: 'mapa'; lat: string; lng: string }
  | { tipo: 'lista'; campos: Campo[] | ((item: Valores) => Campo[]); criar: () => Valores; resumo: (item: Valores) => string; um: string }
  | { tipo: 'textos'; um: string; minimo?: number; maximo?: number }
  | { tipo: 'blocos' }
);

export interface Grupo {
  titulo: string;
  ajuda?: string;
  /** Outra tela que cuida da mesma parte do site. Só aparece para quem pode abrir. */
  atalho?: { para: string; nome: string };
  campos: Campo[];
  quando?: (v: Valores) => boolean;
}

export const lerCampo = (v: Valores | undefined, nome: string): any => nome.split('.').reduce<any>((o, k) => o?.[k], v);

export function gravarCampo(v: Valores, nome: string, novo: unknown): Valores {
  const [k, ...resto] = nome.split('.');
  return { ...v, [k]: resto.length ? gravarCampo(v[k] ?? {}, resto.join('.'), novo) : novo };
}

const LINK = /^(\/|https?:\/\/|mailto:|tel:|#)/i;
const ENDERECO = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export function validar(campos: Campo[], valores: Valores): Record<string, string> {
  const erros: Record<string, string> = {};
  for (const c of campos) {
    if (c.quando && !c.quando(valores)) continue;
    const v = lerCampo(valores, c.nome);
    const vazio = v === null || v === undefined || (typeof v === 'string' && !v.trim()) || (Array.isArray(v) && !v.length);
    if (vazio) {
      if (c.obrigatorio) erros[c.nome] = 'Preencha este campo.';
      continue;
    }
    if (c.tipo === 'youtube' && !idYoutube(v)) erros[c.nome] = 'Cole o endereço do vídeo no YouTube.';
    else if (c.tipo === 'vista' && faltaNaVista(v)) erros[c.nome] = faltaNaVista(v);
    else if (c.tipo === 'link' && c.externo && !/^https?:\/\//i.test(v)) erros[c.nome] = 'Cole o endereço completo, começando com https://';
    else if (c.tipo === 'link' && !LINK.test(v)) erros[c.nome] = 'Comece com / para páginas do site ou https:// para outros sites.';
    else if (c.tipo === 'endereco' && !ENDERECO.test(v)) erros[c.nome] = 'Use só letras minúsculas sem acento, números e hífen.';
    else if (c.tipo === 'lista') {
      const ruim = (v as Valores[]).findIndex((item) => Object.keys(validar(typeof c.campos === 'function' ? c.campos(item) : c.campos, item)).length);
      if (ruim >= 0) erros[c.nome] = `Confira o item ${ruim + 1}: falta preencher algum campo.`;
    } else if (c.tipo === 'blocos') {
      const ruim = (v as Bloco[]).findIndex(faltaNoBloco);
      if (ruim >= 0) erros[c.nome] = `Confira a seção ${ruim + 1} (${BLOCOS[(v as Bloco[])[ruim].tipo].nome}): falta preencher algum campo.`;
    }
  }
  return erros;
}

/** A seção tem campo obrigatório vazio ou preenchido errado. */
export const faltaNoBloco = (b: Bloco) => Boolean(BLOCOS[b.tipo]) && Object.keys(validar(BLOCOS[b.tipo].campos, b)).length > 0;

/** Hora de Brasília no formato que o campo de data do navegador usa, e de volta para o instante exato. */
export { paraCampoLocal, deCampoLocal } from '../../dominio/datas';
