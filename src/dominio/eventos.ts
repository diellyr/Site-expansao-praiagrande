import type { TipoEvento } from './tipos';

export interface InfoTipo {
  nome: string;
  plural: string;
  resumo: string;
  versiculo: string;
  referencia: string;
}

export const TIPOS_EVENTO: Record<TipoEvento, InfoTipo> = {
  culto: {
    nome: 'Culto Expansão',
    plural: 'Cultos',
    resumo: 'O culto da mocidade, que passa por uma congregação diferente a cada vez.',
    versiculo: 'Alegrei-me quando me disseram: Vamos à Casa do SENHOR!',
    referencia: 'Salmos 122:1',
  },
  ignicao: {
    nome: 'Ignição',
    plural: 'Ignições',
    resumo: 'Mocidade reunida nas congregações para acender o coração na Palavra e na oração.',
    versiculo: 'Sede fervorosos no espírito, servindo ao Senhor.',
    referencia: 'Romanos 12:11',
  },
  imersao: {
    nome: 'Imersão',
    plural: 'Imersões',
    resumo: 'Um encontro mais longo, com louvor, Palavra e comunhão nas cidades da Baixada Santista.',
    versiculo: 'As águas eram profundas, águas que se deviam passar a nado.',
    referencia: 'Ezequiel 47:5',
  },
  vigilia: {
    nome: 'Vigília',
    plural: 'Vigílias',
    resumo: 'A noite inteira em oração, das 23h30 até o amanhecer.',
    versiculo: 'Vigiai e orai, para que não entreis em tentação.',
    referencia: 'Mateus 26:41',
  },
  flow: {
    nome: 'Flow',
    plural: 'Flow',
    resumo: 'Encontro da juventude com louvor e Palavra nas cidades da região.',
    versiculo: 'Regozija-te e exulta de todo o coração.',
    referencia: 'Sofonias 3:14',
  },
  especial: {
    nome: 'Especial',
    plural: 'Especiais',
    resumo: 'Datas especiais da mocidade.',
    versiculo: 'E perseveravam na doutrina dos apóstolos, e na comunhão, e no partir do pão, e nas orações.',
    referencia: 'Atos 2:42',
  },
};

export const ORDEM_TIPOS: TipoEvento[] = ['culto', 'ignicao', 'imersao', 'vigilia', 'flow', 'especial'];
