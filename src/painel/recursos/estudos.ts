import type { TipoEstudo } from '../../dominio/tipos';
import type { Campo, Grupo, Valores } from '../formulario/tipos';

const c = (nome: string) => `conteudo.${nome}`;

export const TIPOS_DE_ESTUDO: Record<TipoEstudo, string> = { texto: 'Estudo escrito', quiz: 'Quiz', slides: 'Apresentação', avaliacao: 'Avaliação' };

/** Ponto de partida de cada tipo de estudo. */
export const MODELOS: Record<TipoEstudo, Valores> = {
  texto: { texto: '' },
  quiz: { jogo: '', intro: '', tempo: 30, pontos_facil: 10, pontos_dificil: 20, times: ['Time 1', 'Time 2', 'Time 3', 'Time 4'], som: true },
  slides: { slides: [{ tipo: 'capa', sobretitulo: '', titulo: '', texto: '', botao: 'Começar' }] },
  avaliacao: {
    capa: { titulo: '', texto: '', frase: '' }, nota: '', perfil: [], secoes: [], penalidade_aceitar: 6, penalidade_relevar: 2,
    resultados: [
      { chave: 'verde', minimo: 80, rotulo: 'Caminho bem firmado', diagnostico: '', conselho: '' },
      { chave: 'laranja', minimo: 55, rotulo: 'Está no caminho', diagnostico: '', conselho: '' },
      { chave: 'vermelho', minimo: 0, rotulo: 'Ainda não é o momento', diagnostico: '', conselho: '' },
    ],
    nota_idade: '', nota_financeira: '', frases: [],
  },
};

// ---------------------------------------------------------------- apresentação

const SLIDES: Record<string, string> = {
  capa: 'Capa', frase: 'Frase', versiculo: 'Versículo', colunas: 'Colunas', rotulos: 'Rótulos que somem', desafio: 'Desafio', assinatura: 'Assinatura', final: 'Final com pergunta',
};
const usa = (campo: string, tipos: string[], x: Valores) => tipos.includes(x.tipo) || Boolean(Array.isArray(x[campo]) ? x[campo].length : x[campo]);

function camposDoSlide(x: Valores): Campo[] {
  const t = String(x.tipo);
  return [
    { nome: 'tipo', rotulo: 'Tipo', tipo: 'escolha', opcoes: Object.entries(SLIDES) },
    { nome: 'sobretitulo', rotulo: 'Linha de cima', tipo: 'texto', max: 60, quando: (v) => v.tipo !== 'colunas' || Boolean(v.sobretitulo) },
    { nome: 'titulo', rotulo: t === 'versiculo' ? 'Versículo' : 'Título', tipo: 'paragrafo', linhas: 2, obrigatorio: true },
    { nome: 'referencia', rotulo: 'Referência', tipo: 'texto', max: 60, quando: (v) => usa('referencia', ['versiculo'], v) },
    { nome: 'texto', rotulo: t === 'versiculo' ? 'Comentário' : t === 'colunas' ? 'Linha de cima' : 'Texto', tipo: 'paragrafo', linhas: 3 },
    { nome: 'itens', rotulo: 'Itens', tipo: 'textos', um: 'Item', quando: (v) => usa('itens', ['rotulos', 'desafio'], v) },
    {
      nome: 'colunas', rotulo: 'Colunas', tipo: 'lista', um: 'Coluna', resumo: (v) => v.titulo, criar: () => ({ titulo: '', subtitulo: '', texto: '', itens: [], destaque: false }), quando: (v) => usa('colunas', ['colunas'], v),
      campos: [
        { nome: 'titulo', rotulo: 'Título', tipo: 'texto', max: 80 }, { nome: 'subtitulo', rotulo: 'Subtítulo', tipo: 'texto', max: 120 }, { nome: 'texto', rotulo: 'Texto', tipo: 'paragrafo', linhas: 3 },
        { nome: 'itens', rotulo: 'Itens', tipo: 'textos', um: 'Item' }, { nome: 'destaque', rotulo: 'Coluna em destaque', tipo: 'sim_nao' },
      ],
    },
    { nome: 'dica', rotulo: 'O que a pessoa deve tocar', tipo: 'texto', max: 160, quando: (v) => usa('dica', ['rotulos', 'assinatura'], v) },
    { nome: 'revela', rotulo: 'Frase que aparece depois', tipo: 'paragrafo', linhas: 2, quando: (v) => usa('revela', ['rotulos', 'assinatura'], v) },
    { nome: 'botao', rotulo: 'Botão', tipo: 'texto', max: 40, largura: 'meia', quando: (v) => usa('botao', ['capa', 'final'], v) },
    { nome: 'botao_url', rotulo: 'O botão leva para', tipo: 'link', largura: 'meia', quando: (v) => usa('botao_url', ['final'], v) },
  ];
}

// ---------------------------------------------------------------- avaliação

let n = 0;
const novoId = (letra: string) => `${letra}${Date.now().toString(36)}${n++}`;

const perguntaDaAvaliacao: Campo[] = [
  { nome: 'texto', rotulo: 'Pergunta', tipo: 'paragrafo', linhas: 2, obrigatorio: true },
  { nome: 'tipo', rotulo: 'Resposta', tipo: 'escolha', opcoes: [['sim_nao', 'Sim ou não'], ['escala', 'Escala de 0 a 5'], ['alerta', 'Sinal de alerta']] },
  { nome: 'peso', rotulo: 'Peso', tipo: 'numero', minimo: 0, maximo: 50, largura: 'terco' },
  { nome: 'inverso', rotulo: 'Quanto maior a resposta, menos pontos', tipo: 'sim_nao', quando: (v) => v.tipo !== 'alerta' },
  { nome: 'pontas', rotulo: 'O que dizer nas duas pontas da escala', tipo: 'textos', um: 'Ponta', minimo: 2, maximo: 2, quando: (v) => v.tipo === 'escala' },
];

const avaliacao: Grupo[] = [
  { titulo: 'Capa da avaliação', campos: [{ nome: c('capa.titulo'), rotulo: 'Título', tipo: 'texto', max: 120 }, { nome: c('capa.texto'), rotulo: 'Texto', tipo: 'rico', linhas: 5 }, { nome: c('capa.frase'), rotulo: 'Frase de abertura', tipo: 'paragrafo', linhas: 2 }, { nome: c('nota'), rotulo: 'Nota no fim', tipo: 'paragrafo', linhas: 2 }] },
  {
    titulo: 'Sobre a pessoa', ajuda: 'Perguntas de perfil. Não contam pontos.',
    campos: [{
      nome: c('perfil'), rotulo: 'Perguntas de perfil', tipo: 'lista', um: 'Pergunta', resumo: (x) => x.rotulo, criar: () => ({ id: novoId('f'), rotulo: '', opcoes: ['Sim', 'Não'] }),
      campos: [{ nome: 'rotulo', rotulo: 'Pergunta', tipo: 'texto', obrigatorio: true }, { nome: 'opcoes', rotulo: 'Respostas', tipo: 'textos', um: 'Resposta', minimo: 2, quando: (v) => !v.escala }],
    }],
  },
  {
    titulo: 'Partes', ajuda: 'Cada parte tem um versículo e as suas perguntas.',
    campos: [{
      nome: c('secoes'), rotulo: 'Partes da avaliação', tipo: 'lista', um: 'Parte', resumo: (x) => [x.numeral, x.titulo].filter(Boolean).join('. '),
      criar: () => ({ numeral: '', titulo: '', subtitulo: '', versiculo: '', referencia: '', frase: '', intro: '', alertas: false, perguntas: [] }),
      campos: [
        { nome: 'numeral', rotulo: 'Número', tipo: 'texto', max: 8, largura: 'terco', exemplo: 'I', obrigatorio: true }, { nome: 'titulo', rotulo: 'Título', tipo: 'texto', max: 120, obrigatorio: true }, { nome: 'subtitulo', rotulo: 'Subtítulo', tipo: 'texto', max: 200 },
        { nome: 'versiculo', rotulo: 'Versículo', tipo: 'paragrafo', linhas: 2 }, { nome: 'referencia', rotulo: 'Referência', tipo: 'texto', max: 60, largura: 'meia' },
        { nome: 'frase', rotulo: 'Frase', tipo: 'paragrafo', linhas: 2 }, { nome: 'intro', rotulo: 'Orientação antes das perguntas', tipo: 'paragrafo', linhas: 2 },
        { nome: 'alertas', rotulo: 'Esta parte é de sinais de alerta', tipo: 'sim_nao', ajuda: 'A pessoa marca se aceitaria, relevaria ou não aceitaria cada situação.' },
        { nome: 'perguntas', rotulo: 'Perguntas', tipo: 'lista', um: 'Pergunta', resumo: (x) => x.texto, criar: () => ({ id: novoId('p'), tipo: 'sim_nao', peso: 4, texto: '' }), campos: perguntaDaAvaliacao },
      ],
    }],
  },
  {
    titulo: 'Resultado', ajuda: 'O resultado aparece só para quem respondeu. Nada é enviado para a igreja.',
    campos: [
      { nome: c('penalidade_aceitar'), rotulo: 'Pontos perdidos ao aceitar um alerta', tipo: 'numero', minimo: 0, maximo: 50, largura: 'meia' }, { nome: c('penalidade_relevar'), rotulo: 'Pontos perdidos ao relevar um alerta', tipo: 'numero', minimo: 0, maximo: 50, largura: 'meia' },
      {
        nome: c('resultados'), rotulo: 'Resultados possíveis', tipo: 'lista', um: 'Resultado', resumo: (x) => `${x.rotulo} (a partir de ${x.minimo} pontos)`, criar: () => ({ chave: 'laranja', minimo: 0, rotulo: '', diagnostico: '', conselho: '' }),
        campos: [
          { nome: 'rotulo', rotulo: 'Nome do resultado', tipo: 'texto', max: 80, obrigatorio: true }, { nome: 'minimo', rotulo: 'A partir de', tipo: 'numero', minimo: 0, maximo: 100, sufixo: 'pontos', largura: 'terco' },
          { nome: 'chave', rotulo: 'Cor', tipo: 'escolha', opcoes: [['verde', 'Verde'], ['laranja', 'Laranja'], ['vermelho', 'Vermelho']] },
          { nome: 'diagnostico', rotulo: 'O que significa', tipo: 'paragrafo', linhas: 3 }, { nome: 'conselho', rotulo: 'Conselho', tipo: 'paragrafo', linhas: 3 },
        ],
      },
      { nome: c('nota_idade'), rotulo: 'Nota sobre idade', tipo: 'paragrafo', linhas: 2 }, { nome: c('nota_financeira'), rotulo: 'Nota sobre vida financeira', tipo: 'paragrafo', linhas: 2 },
      { nome: c('frases'), rotulo: 'Frases para compartilhar', tipo: 'textos', um: 'Frase' },
    ],
  },
];

const PROPRIOS: Record<TipoEstudo, Grupo[]> = {
  texto: [{ titulo: 'Estudo', campos: [{ nome: c('texto'), rotulo: 'Texto do estudo', tipo: 'rico', linhas: 18, obrigatorio: true }] }],
  quiz: [
    {
      titulo: 'O jogo', ajuda: 'As perguntas ficam no fim desta tela.',
      campos: [
        { nome: c('jogo'), rotulo: 'Nome do jogo', tipo: 'texto', max: 60 }, { nome: c('intro'), rotulo: 'Como funciona', tipo: 'rico', linhas: 3 },
        { nome: c('tempo'), rotulo: 'Tempo por pergunta', tipo: 'numero', minimo: 5, maximo: 300, sufixo: 'segundos', largura: 'terco' },
        { nome: c('pontos_facil'), rotulo: 'Pergunta fácil vale', tipo: 'numero', minimo: 1, maximo: 1000, sufixo: 'pontos', largura: 'terco' },
        { nome: c('pontos_dificil'), rotulo: 'Pergunta difícil vale', tipo: 'numero', minimo: 1, maximo: 1000, sufixo: 'pontos', largura: 'terco' },
        { nome: c('times'), rotulo: 'Times', tipo: 'textos', um: 'Time', minimo: 2, maximo: 12 }, { nome: c('som'), rotulo: 'Tocar som nas respostas', tipo: 'sim_nao' },
      ],
    },
  ],
  slides: [{
    titulo: 'Slides', ajuda: 'Arraste para mudar a ordem.',
    campos: [{ nome: c('slides'), rotulo: 'Slides', tipo: 'lista', um: 'Slide', campos: camposDoSlide, criar: () => ({ tipo: 'frase', sobretitulo: '', titulo: '', texto: '' }), resumo: (x) => [SLIDES[x.tipo], String(x.titulo || x.texto || '').replace(/\s+/g, ' ').slice(0, 70)].filter(Boolean).join(': ') }],
  }],
  avaliacao,
};

export function gruposDoEstudo(v: Valores): Grupo[] {
  return [
    {
      titulo: 'O estudo',
      campos: [
        { nome: 'titulo', rotulo: 'Título', tipo: 'texto', max: 120, obrigatorio: true },
        { nome: 'tipo', rotulo: 'Formato', tipo: 'escolha', opcoes: [['texto', 'Estudo escrito', 'Um texto para ler com calma'], ['quiz', 'Quiz', 'Perguntas com tempo e times'], ['slides', 'Apresentação', 'Telas para projetar no encontro'], ['avaliacao', 'Avaliação', 'Perguntas que levam a um resultado']] },
        { nome: 'resumo', rotulo: 'Resumo', tipo: 'paragrafo', linhas: 2, max: 240, ajuda: 'Aparece na lista de estudos.' },
        { nome: 'versiculo_texto', rotulo: 'Versículo de abertura', tipo: 'paragrafo', linhas: 2 }, { nome: 'versiculo_ref', rotulo: 'Referência', tipo: 'texto', max: 60, largura: 'meia' },
        { nome: 'capa_id', rotulo: 'Capa', tipo: 'imagem' },
      ],
    },
    ...PROPRIOS[(v.tipo as TipoEstudo) ?? 'texto'],
    {
      titulo: 'Publicação',
      campos: [{ nome: 'publicado', rotulo: 'Estudo no ar', tipo: 'sim_nao' }, { nome: 'slug', rotulo: 'Endereço', tipo: 'endereco', prefixo: '/aprendizado/', obrigatorio: true, de: (x) => x.titulo ?? '' }],
    },
  ];
}
