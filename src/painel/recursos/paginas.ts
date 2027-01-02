import type { Campo, Grupo, Valores } from '../formulario/tipos';

const c = (nome: string) => `conteudo.${nome}`;
const texto = (nome: string, rotulo: string, extra: Partial<Campo> = {}): Campo => ({ nome: c(nome), rotulo, tipo: 'texto', max: 160, ...extra } as Campo);
const rico = (nome: string, rotulo: string, linhas = 4, extra: Partial<Campo> = {}): Campo => ({ nome: c(nome), rotulo, tipo: 'rico', linhas, ...extra } as Campo);
const foto = (nome: string, rotulo: string, extra: Partial<Campo> = {}): Campo => ({ nome: c(nome), rotulo, tipo: 'imagem', ...extra } as Campo);

/** Título e texto de cada parte da página inicial. */
const parte = (chave: string, titulo: string, ajuda?: string, mais: Campo[] = []): Grupo => ({
  titulo, ajuda, campos: [texto(`${chave}_titulo`, 'Título', { obrigatorio: true }), rico(`${chave}_texto`, 'Texto', 3), ...mais],
});

/** Textos e imagens próprios de cada página do site. */
const PROPRIOS: Record<string, Grupo[]> = {
  inicio: [
    {
      titulo: 'Abertura', ajuda: 'A primeira coisa que a pessoa vê ao entrar no site. O próximo encontro aparece logo abaixo e vem sozinho da agenda.',
      campos: [
        texto('capa_nome', 'Nome acima do título', { max: 60 } as Partial<Campo>),
        { nome: c('capa_titulo'), rotulo: 'Título', tipo: 'paragrafo', linhas: 2, max: 80, obrigatorio: true, ajuda: 'Cada linha daqui é uma linha no site. Duas linhas curtas aparecem melhor. Escreva _assim_ o trecho em itálico amarelo.' },
        { nome: c('capa_texto'), rotulo: 'Texto de apoio', tipo: 'paragrafo', linhas: 3, max: 240 },
        foto('capa_foto', 'Trocar a foto da abertura', { ajuda: 'Sem nada aqui, fica a foto do jovem em adoração. Prefira fotos deitadas, escuras e com a pessoa do lado direito.' }),
        texto('capa_botao', 'Botão amarelo', { largura: 'meia', max: 30 } as Partial<Campo>), { nome: c('capa_botao_url'), rotulo: 'Leva para', tipo: 'link', largura: 'meia' },
      ],
    },
    {
      titulo: 'Versículo que se move', ajuda: 'As letras respondem à rolagem da página.',
      campos: [
        { nome: c('versiculo_texto'), rotulo: 'Versículo', tipo: 'paragrafo', linhas: 4, ajuda: 'Escreva *assim* a palavra que deve se alargar e _assim_ a que deve ficar mais forte.' },
        texto('versiculo_ref', 'Referência', { largura: 'meia', max: 60 } as Partial<Campo>),
      ],
    },
    parte('quem', 'Quem somos', undefined, [foto('quem_midia', 'Foto')]),
    parte('eventos', 'Eventos', 'Os próximos eventos entram sozinhos.'),
    parte('congregacoes', 'Congregações', 'A lista vem do menu Congregações.'),
    { ...parte('pessoas', 'Integrantes e departamentos', 'As fotos vêm de Integrantes e da equipe de cada departamento.'), atalho: { para: 'transicoes?parte=rostos', nome: 'Escolher como as fotos passam' } },
    parte('filme', 'Filme e música', 'O filme e a música são trocados em Configurações.', [
      { nome: c('mostrar_filme'), rotulo: 'Mostrar o filme', tipo: 'sim_nao', ajuda: 'Desligado, esta parte fica só com a música. Se o texto falar do filme, mude também.' },
      texto('capa_filme', 'Chamada na abertura', { max: 30, exemplo: 'Assistir ao filme', ajuda: 'Aparece no alto da página, ao lado do botão amarelo, e leva ao filme. Vazia, não aparece.', quando: (v) => Boolean(v.conteudo?.mostrar_filme) } as Partial<Campo>),
    ]),
    parte('videos', 'Vídeos'),
    parte('aprendizado', 'Aprendizado'),
    parte('testemunhos', 'Testemunhos'),
    parte('ideias', 'Banco de ideias'),
    parte('contato', 'Contato'),
  ],
  'quem-somos': [
    { titulo: 'Quem somos', campos: [texto('chamada', 'Título', { obrigatorio: true }), rico('texto', 'Texto', 8, { obrigatorio: true }), foto('midia_1', 'Foto da abertura')] },
    { titulo: 'Frase em destaque', campos: [{ nome: c('destaque'), rotulo: 'Frase', tipo: 'paragrafo', linhas: 2, max: 200 }] },
    { titulo: 'O que nós fazemos', campos: [texto('fazemos_titulo', 'Título'), rico('fazemos_texto', 'Texto', 6), foto('midia_2', 'Foto')] },
    { titulo: 'O que você encontra', campos: [texto('encontra_titulo', 'Título'), rico('encontra_texto', 'Texto', 6), foto('midia_3', 'Foto')] },
    { titulo: 'Versículos', ajuda: 'Os versículos vêm do menu Versículos.', campos: [texto('versiculos_titulo', 'Título')] },
  ],
  eventos: [{ titulo: 'Textos', campos: [rico('texto', 'Texto da abertura', 3), { nome: c('vazio'), rotulo: 'Quando não há evento marcado', tipo: 'paragrafo', linhas: 2 }] }],
  congregacoes: [{ titulo: 'Textos', campos: [rico('texto', 'Texto da abertura', 3), rico('nota', 'Aviso no fim da lista', 3)] }],
  contato: [{ titulo: 'Textos', campos: [rico('texto', 'Texto da abertura', 2), texto('chamada', 'Título do formulário', { obrigatorio: true }), rico('nota', 'Texto ao lado do formulário', 4)] }],
  testemunhos: [
    { titulo: 'Versículo da abertura', campos: [{ nome: c('versiculo_texto'), rotulo: 'Versículo', tipo: 'paragrafo', linhas: 3 }, texto('versiculo_ref', 'Referência', { largura: 'meia', max: 60 } as Partial<Campo>)] },
    { titulo: 'Convite para contar', campos: [texto('chamada', 'Título', { obrigatorio: true }), rico('texto', 'Texto', 4), { nome: c('vazio'), rotulo: 'Enquanto não há testemunho publicado', tipo: 'paragrafo', linhas: 2 }] },
    {
      titulo: 'Testemunhos da Bíblia',
      campos: [
        texto('exemplos_titulo', 'Título'),
        {
          nome: c('exemplos'), rotulo: 'Jovens da Bíblia', tipo: 'lista', um: 'Exemplo', resumo: (x) => x.nome, criar: () => ({ nome: '', texto: '', ref: '', nota: '' }),
          campos: [
            { nome: 'nome', rotulo: 'Nome', tipo: 'texto', obrigatorio: true, largura: 'meia', max: 60 }, { nome: 'ref', rotulo: 'Referência', tipo: 'texto', largura: 'meia', max: 60 },
            { nome: 'texto', rotulo: 'Versículo', tipo: 'paragrafo', linhas: 3, obrigatorio: true }, { nome: 'nota', rotulo: 'O que aconteceu', tipo: 'paragrafo', linhas: 2 },
          ],
        },
      ],
    },
  ],
  ideias: [{ titulo: 'Textos', campos: [texto('chamada', 'Título', { obrigatorio: true }), rico('texto', 'Texto', 4), { nome: c('vazio'), rotulo: 'Enquanto não há ideia publicada', tipo: 'paragrafo', linhas: 2 }] }],
  privacidade: [{ titulo: 'Texto', campos: [rico('texto', 'Política de privacidade', 16, { obrigatorio: true })] }],
};
const SO_TEXTO: Grupo[] = [{ titulo: 'Texto', campos: [rico('texto', 'Texto da abertura', 3)] }];

const compartilhar: Grupo = {
  titulo: 'Compartilhamento', ajuda: 'O que aparece quando alguém manda o link da página.',
  campos: [{ nome: 'descricao', rotulo: 'Resumo', tipo: 'paragrafo', linhas: 2, max: 200 }, { nome: 'capa_id', rotulo: 'Imagem', tipo: 'imagem', ajuda: 'Sem imagem, entra a arte padrão da Expansão.' }],
};

export function gruposDaPagina(v: Valores): Grupo[] {
  const livre = v.tipo !== 'sistema';
  return [
    {
      titulo: 'A página',
      campos: [
        { nome: 'titulo', rotulo: 'Título', tipo: 'texto', max: 80, obrigatorio: true },
        ...(livre ? [
          rico('texto', 'Texto da abertura', 4),
          { nome: c('cor'), rotulo: 'Cor da abertura', tipo: 'cor' } as Campo,
          { nome: 'slug', rotulo: 'Endereço', tipo: 'endereco', prefixo: '/', obrigatorio: true, de: (x: Valores) => x.titulo ?? '' } as Campo,
        ] : []),
      ],
    },
    ...(livre ? [] : PROPRIOS[v.slug] ?? SO_TEXTO),
    {
      titulo: livre ? 'Seções' : 'Seções extras',
      ajuda: livre ? 'Monte a página juntando seções. Arraste para mudar a ordem.' : 'Entram no fim da página, antes do rodapé.',
      campos: [{ nome: 'blocos', rotulo: livre ? 'Seções da página' : 'Seções', tipo: 'blocos' }],
    },
    compartilhar,
    ...(livre ? [{ titulo: 'Publicação', campos: [{ nome: 'publicado', rotulo: 'Página no ar', tipo: 'sim_nao', ajuda: 'Desligada, só quem edita o site encontra aqui no painel.' } as Campo] }] : []),
  ];
}
