import type { ComponentType } from 'react';
import type { Acesso } from '../acesso';
import type { Linha } from '../dados';
import type { Grupo, Valores } from '../formulario/tipos';

/** Uma data que se repete todo ano. */
export interface DiaDoAno { dia: number; mes: number }

export interface ResumoDeLinha {
  titulo: string;
  detalhe?: string;
  /** Id da foto. null mostra a seta da marca; undefined não reserva espaço. */
  foto?: string | null;
  /** Endereço de uma imagem de fora, quando não há foto na biblioteca. */
  imagem?: string;
  /** Mostra dia e mês no lugar da foto. */
  data?: string | DiaDoAno;
  marcas?: { texto: string; tom?: 'ouro' | 'preto' | 'vermelho' }[];
}

/** Nome de um item ligado, pela tabela e pelo id. */
export type NomeDe = (tabela: string, id: string | null | undefined) => string;

/** Tudo o que o painel precisa saber para listar, criar, editar e excluir itens de uma tabela. */
export interface Recurso {
  modulo: string;
  tabela: string;
  um: string;
  novo: string;
  salvo: string;
  texto: string;
  vazio: string;
  ordem: [string, boolean][];
  /** Botão no alto da lista que abre o site para quem edita ver como fica. */
  verNoSite?: { rotulo: string; endereco: string };
  /** Item que fica sempre no alto da lista. */
  primeiro?: (l: Linha) => boolean;
  /** O que a pessoa faz depois de criar, quando ainda falta uma parte (fotos, equipe, perguntas). */
  proximo?: string | ((v: Valores) => string);
  /** Divide a lista em partes com título (o mês, por exemplo). A lista já vem na ordem das partes. */
  parte?: (l: Linha) => string;
  /** Permite arrastar para mudar a ordem. */
  ordenavel?: boolean;
  retrato?: boolean;
  refs?: string[];
  busca: (l: Linha) => string;
  linha: (l: Linha, nome: NomeDe) => ResumoDeLinha;
  filtros?: { nome: string; teste: (l: Linha) => boolean; inverter?: boolean }[];
  grupos: Grupo[] | ((v: Valores, acesso: Acesso) => Grupo[]);
  padrao: (acesso: Acesso) => Valores;
  nomeDe: (l: Valores) => string;
  /** Página do site onde o item aparece. */
  site?: (l: Linha) => string | null;
  /** Completa o item que veio do banco com o que o site já mostra enquanto ninguém preencheu. */
  aoAbrir?: (l: Linha) => Linha;
  /** Ajusta outros campos quando um muda. */
  derivar?: (depois: Valores, antes: Valores) => Valores;
  antesDeSalvar?: (v: Valores) => Valores;
  /** O que vai para o item novo quando este é duplicado. */
  duplicar?: (l: Linha) => Valores;
  podeDuplicar?: (l: Linha) => boolean;
  /** Itens que vão junto na cópia. */
  filhos?: { tabela: string; ligacao: string; limpar?: Valores };
  /** Ação de abrir o item para quem só vê (baixar um material, por exemplo). */
  abrir?: (l: Linha) => (() => void) | null;
  podeEditar?: (l: Linha, a: Acesso) => boolean;
  podeExcluir?: (l: Linha, a: Acesso) => boolean;
  antesDeExcluir?: (l: Linha) => Promise<string>;
  /** Roda antes de excluir o registro (apagar o arquivo dele, por exemplo). */
  aoExcluir?: (l: Linha) => Promise<void>;
  depoisDeSalvar?: (l: Linha, antes: Linha | null) => Promise<void>;
  /** A exclusão apaga arquivos: não oferece desfazer. */
  semVolta?: boolean;
  /** Partes gravadas na hora, fora do formulário: fotos do álbum, equipe, perguntas, presenças. */
  Extras?: ComponentType<{ linha: Linha; podeEditar: boolean }>;
}
