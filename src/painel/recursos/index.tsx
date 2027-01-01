import { contagem, dataPorExtenso, dataSimples, diaDaSemana, diasAte, diasNoMes, hora, local, MESES } from '../../dominio/datas';
import { ORDEM_TIPOS, TIPOS_EVENTO } from '../../dominio/eventos';
import { comAbertura } from '../../dominio/inicio';
import { textoPuro } from '../../dominio/texto';
import type { TipoEstudo } from '../../dominio/tipos';
import { idYoutube } from '../../dominio/youtube';
import { banco } from '../cliente';
import { invalidar, listar, type Linha } from '../dados';
import type { Campo, Grupo, Valores } from '../formulario/tipos';
import { ColocarNoMenu, EquipeDoDepartamento, FotosDoAlbum, PerguntasDoQuiz, PessoasDaEscala, PresencasDoEvento } from './Extras';
import { SITUACAO_DA_IDEIA } from '../telas/Mocidade';
import { gruposDoEstudo, MODELOS, TIPOS_DE_ESTUDO } from './estudos';
import { gruposDaPagina } from './paginas';
import { abrirMaterial, apagarArquivo } from './materiais';
import type { Recurso } from './tipos';

const DIA = 86_400_000;
const agora = () => Date.now();
const fimDoEvento = (e: Linha) => (e.fim ? Date.parse(e.fim) : Date.parse(e.inicio) + 3 * 3_600_000);
const ler = (l: Linha, ...campos: string[]) => campos.map((c) => l[c]).filter(Boolean).join(' ');
const sem = (l: Linha, ...campos: string[]): Valores => Object.fromEntries(Object.entries(l).filter(([k]) => !['id', 'slug', 'criado_em', 'atualizado_em', ...campos].includes(k)));
const maisSeteDias = (d: string | null) => (d ? new Date(Date.parse(d) + 7 * DIA).toISOString() : null);
const rascunho = { texto: 'Rascunho', tom: 'preto' as const };
const seFora = (l: Linha) => (l.publicado ? [] : [rascunho]);

/** Ao mudar o começo, o término acompanha. */
const acompanharFim = (depois: Valores, antes: Valores): Valores => {
  if (!depois.fim || !antes.inicio || !depois.inicio || depois.inicio === antes.inicio || depois.fim !== antes.fim) return depois;
  return { ...depois, fim: new Date(Date.parse(depois.fim) + Date.parse(depois.inicio) - Date.parse(antes.inicio)).toISOString() };
};

const publicacao = (rotulo: string, prefixo: string, de: string, mais: Campo[] = []): Grupo => ({
  titulo: 'Publicação',
  campos: [{ nome: 'publicado', rotulo, tipo: 'sim_nao' }, ...mais, { nome: 'slug', rotulo: 'Endereço', tipo: 'endereco', prefixo, obrigatorio: true, de: (v) => v[de] ?? '' }],
});

const eventos: Recurso = {
  modulo: 'eventos', tabela: 'eventos', um: 'este evento', novo: 'Novo evento', salvo: 'Evento salvo.',
  texto: 'Tudo o que entra aqui aparece na agenda, no calendário e na página inicial.',
  vazio: 'Quando você criar um evento, ele aparece aqui e no site.',
  ordem: [['inicio', true]], refs: ['congregacoes'],
  busca: (l) => ler(l, 'titulo', 'local_nome', 'cidade', 'endereco', 'preletor'),
  linha: (l, nome) => ({
    titulo: l.titulo, data: l.inicio,
    detalhe: [`${diaDaSemana(l.inicio)}, ${hora(l.inicio)}`, l.online ? 'on-line' : l.local_nome || nome('congregacoes', l.congregacao_id) || l.cidade].filter(Boolean).join(', '),
    marcas: [
      ...(l.cancelado ? [{ texto: 'Cancelado', tom: 'vermelho' as const }] : []), ...seFora(l),
      ...(l.destaque && fimDoEvento(l) > agora() ? [{ texto: 'Destaque', tom: 'ouro' as const }] : []),
      ...(diasAte(l.inicio) >= 0 && diasAte(l.inicio) <= 14 && !l.cancelado ? [{ texto: contagem(l.inicio) }] : []),
    ],
  }),
  filtros: [
    { nome: 'Próximos', teste: (l) => fimDoEvento(l) >= agora() },
    { nome: 'Realizados', teste: (l) => fimDoEvento(l) < agora(), inverter: true },
    { nome: 'Rascunhos', teste: (l) => !l.publicado },
  ],
  grupos: [
    {
      titulo: 'O evento',
      campos: [
        { nome: 'titulo', rotulo: 'Nome do evento', tipo: 'texto', max: 120, obrigatorio: true, exemplo: 'Culto Expansão Samambaia' },
        { nome: 'tipo', rotulo: 'Tipo', tipo: 'escolha', opcoes: ORDEM_TIPOS.map((t) => [t, TIPOS_EVENTO[t].nome]), largura: 'meia' },
        { nome: 'preletor', rotulo: 'Quem prega', tipo: 'texto', max: 120, largura: 'meia' },
        { nome: 'inicio', rotulo: 'Começa', tipo: 'datahora', obrigatorio: true, largura: 'meia', ajuda: 'Horário de Brasília.' },
        { nome: 'fim', rotulo: 'Termina', tipo: 'datahora', largura: 'meia' },
        { nome: 'descricao', rotulo: 'Sobre o evento', tipo: 'rico', linhas: 5 },
      ],
    },
    {
      titulo: 'Onde', ajuda: 'Escolha a congregação para usar o endereço dela, ou escreva outro lugar.',
      campos: [
        { nome: 'online', rotulo: 'O evento é on-line', tipo: 'sim_nao' },
        { nome: 'congregacao_id', rotulo: 'Congregação', tipo: 'relacao', tabela: 'congregacoes', vazio: 'Outro lugar', quando: (v) => !v.online },
        { nome: 'local_nome', rotulo: 'Nome do lugar', tipo: 'texto', max: 120, quando: (v) => v.online || !v.congregacao_id || Boolean(v.local_nome) },
        { nome: 'endereco', rotulo: 'Endereço', tipo: 'texto', max: 200, quando: (v) => !v.online && (!v.congregacao_id || Boolean(v.endereco)) },
        { nome: 'cidade', rotulo: 'Cidade', tipo: 'texto', max: 80, largura: 'meia', quando: (v) => !v.online && (!v.congregacao_id || Boolean(v.cidade)) },
        { nome: 'mapa', rotulo: 'Ponto no mapa', tipo: 'mapa', lat: 'lat', lng: 'lng', quando: (v) => !v.online && !v.congregacao_id, ajuda: 'No Google Maps, segure o dedo no lugar (ou clique com o botão direito) e copie os dois números.' },
        { nome: 'link', rotulo: 'Link de inscrição ou transmissão', tipo: 'link', externo: true, exemplo: 'https://…' },
      ],
    },
    { titulo: 'Cartaz', campos: [{ nome: 'capa_id', rotulo: 'Imagem do evento', tipo: 'imagem', ajuda: 'Sem cartaz, o site monta uma arte com o nome e a data.' }] },
    publicacao('Evento no ar', '/eventos/', 'titulo', [
      { nome: 'destaque', rotulo: 'Destacar na página inicial', tipo: 'sim_nao' },
      { nome: 'cancelado', rotulo: 'Evento cancelado', tipo: 'sim_nao', ajuda: 'Continua na agenda com o aviso de cancelado, para ninguém ir à toa.' },
    ]),
  ],
  padrao: () => ({ titulo: '', tipo: 'culto', preletor: '', inicio: null, fim: null, descricao: '', online: false, congregacao_id: null, local_nome: '', endereco: '', cidade: '', lat: null, lng: null, link: '', capa_id: null, destaque: false, cancelado: false, publicado: true, slug: '' }),
  nomeDe: (l) => l.titulo, site: (l) => (l.publicado ? `/eventos/${l.slug}` : null),
  derivar: acompanharFim,
  // Campos escondidos por outra escolha não ficam com valor antigo.
  antesDeSalvar: (v) => (v.online ? { ...v, congregacao_id: null, endereco: '', cidade: '', lat: null, lng: null } : v.congregacao_id ? { ...v, lat: null, lng: null } : v),
  duplicar: (l) => ({ ...sem(l), inicio: maisSeteDias(l.inicio), fim: maisSeteDias(l.fim), cancelado: false, destaque: false }),
  Extras: PresencasDoEvento,
};

const congregacoes: Recurso = {
  modulo: 'congregacoes', tabela: 'congregacoes', um: 'esta congregação', novo: 'Nova congregação', salvo: 'Congregação salva.',
  texto: 'Endereços, dias de culto e fotos. Arraste para mudar a ordem em que aparecem.', vazio: 'Cadastre a primeira congregação.',
  ordem: [['ordem', true], ['nome', true]], ordenavel: true,
  busca: (l) => ler(l, 'nome', 'endereco', 'bairro', 'cidade'),
  linha: (l) => ({ titulo: l.nome, detalhe: [l.endereco, l.dia_mocidade && `mocidade: ${l.dia_mocidade.toLowerCase()}`].filter(Boolean).join(' · '), foto: l.capa_id, marcas: seFora(l) }),
  grupos: [
    {
      titulo: 'A congregação',
      campos: [
        { nome: 'nome', rotulo: 'Nome', tipo: 'texto', max: 80, obrigatorio: true }, { nome: 'dia_mocidade', rotulo: 'Culto de mocidade', tipo: 'texto', max: 80, exemplo: 'Sábado', largura: 'meia' },
        { nome: 'horarios', rotulo: 'Cultos', tipo: 'texto', max: 160, exemplo: 'Cultos todos os dias, a partir das 19h30', largura: 'meia' }, { nome: 'descricao', rotulo: 'Sobre a congregação', tipo: 'rico', linhas: 5 },
        { nome: 'vista_rua', rotulo: 'Frente da igreja no Street View', tipo: 'vista', ajuda: 'Abre a página da congregação, e quem visita pode olhar em volta. No computador, abra o Google Maps, entre no Street View de frente para a igreja, copie o endereço da página e cole aqui.' },
        { nome: 'capa_id', rotulo: 'Foto da congregação', tipo: 'imagem', ajuda: 'Aparece na lista de congregações e quando alguém compartilha a página.' },
        { nome: 'capa_fachada', rotulo: 'A foto mostra a frente da igreja', tipo: 'sim_nao', quando: (v) => Boolean(v.capa_id), ajuda: 'Desligue se ela for de um culto ou do interior. Assim, a lista mostra a frente da igreja pelo Street View, e a foto fica na página da congregação.' },
      ],
    },
    {
      titulo: 'Endereço',
      campos: [
        { nome: 'endereco', rotulo: 'Rua e número', tipo: 'texto', max: 160, obrigatorio: true }, { nome: 'bairro', rotulo: 'Bairro', tipo: 'texto', max: 80, largura: 'meia' }, { nome: 'cidade', rotulo: 'Cidade', tipo: 'texto', max: 80, largura: 'meia' },
        { nome: 'uf', rotulo: 'Estado', tipo: 'texto', max: 2, largura: 'terco' }, { nome: 'cep', rotulo: 'CEP', tipo: 'texto', max: 9, largura: 'terco' },
        { nome: 'mapa', rotulo: 'Ponto no mapa', tipo: 'mapa', lat: 'lat', lng: 'lng', ajuda: 'No Google Maps, segure o dedo no lugar (ou clique com o botão direito) e copie os dois números. É assim que a congregação entra no mapa do site e que o Waze leva até a porta.' },
      ],
    },
    publicacao('Congregação no site', '/congregacoes/', 'nome'),
  ],
  padrao: () => ({ nome: '', dia_mocidade: '', horarios: 'Cultos todos os dias, a partir das 19h30', descricao: '', capa_id: null, capa_fachada: true, vista_rua: '', endereco: '', bairro: '', cidade: 'Praia Grande', uf: 'SP', cep: '', lat: null, lng: null, publicado: true, slug: '' }),
  nomeDe: (l) => l.nome, site: (l) => (l.publicado ? `/congregacoes/${l.slug}` : null),
};

const departamentos: Recurso = {
  modulo: 'departamentos', proximo: 'Depois de salvar, você monta a equipe. Ele também ganha uma função em Permissões.', tabela: 'departamentos', um: 'este departamento', novo: 'Novo departamento', salvo: 'Departamento salvo.',
  texto: 'A página de cada departamento e a equipe que serve nele.', vazio: 'Cadastre o primeiro departamento.',
  ordem: [['ordem', true], ['nome', true]], ordenavel: true,
  busca: (l) => ler(l, 'nome', 'lema'),
  linha: (l) => ({ titulo: l.nome, detalhe: l.lema, foto: l.logo_id ?? l.capa_id, marcas: seFora(l) }),
  grupos: (v, acesso) => [
    {
      titulo: 'O departamento',
      campos: [
        { nome: 'nome', rotulo: 'Nome', tipo: 'texto', max: 80, obrigatorio: true }, { nome: 'lema', rotulo: 'Lema', tipo: 'texto', max: 120 }, { nome: 'descricao', rotulo: 'O que faz', tipo: 'rico', linhas: 5 },
        { nome: 'pai_id', rotulo: 'Faz parte de', tipo: 'relacao', tabela: 'departamentos', vazio: 'Nenhum: é um departamento principal', filtro: (l) => l.id !== v.id && !l.pai_id },
      ],
    },
    { titulo: 'Versículo', campos: [{ nome: 'versiculo_texto', rotulo: 'Versículo', tipo: 'paragrafo', linhas: 3 }, { nome: 'versiculo_ref', rotulo: 'Referência', tipo: 'texto', max: 60, largura: 'meia' }, { nome: 'palavras_de_jesus', rotulo: 'São palavras de Jesus (aparecem em vermelho)', tipo: 'sim_nao' }] },
    { titulo: 'Para saber mais', campos: [{ nome: 'texto', rotulo: 'Texto da página', tipo: 'rico', linhas: 12, ajuda: 'Opcional. Aparece depois da equipe. Cada título abre uma parte nova.' }] },
    { titulo: 'Imagens', campos: [{ nome: 'logo_id', rotulo: 'Marca do departamento', tipo: 'imagem', ajuda: v.logo ? 'Sem imagem aqui, o site usa a marca que já vem desenhada.' : 'Sem imagem, o site escreve o nome do departamento.' }, { nome: 'capa_id', rotulo: 'Foto', tipo: 'imagem' }] },
    ...(acesso.nivel('departamentos') === 2 ? [publicacao('Departamento no site', '/departamentos/', 'nome')] : []),
  ],
  padrao: () => ({ nome: '', lema: '', descricao: '', texto: '', pai_id: null, versiculo_texto: '', versiculo_ref: '', palavras_de_jesus: false, logo: '', logo_id: null, capa_id: null, publicado: true, slug: '' }),
  nomeDe: (l) => l.nome, site: (l) => (l.publicado ? `/departamentos/${l.slug}` : null),
  podeEditar: (l, a) => a.cuidaDe(l.id),
  antesDeExcluir: async () => 'A função dele e as permissões dela também saem.',
  // O departamento novo ganha uma função, com as permissões dela.
  depoisDeSalvar: async (_, antes) => { if (!antes) invalidar('permissoes'); },
  Extras: EquipeDoDepartamento,
};

const integrantes: Recurso = {
  modulo: 'integrantes', tabela: 'integrantes', um: 'este integrante', novo: 'Novo integrante', salvo: 'Integrante salvo.',
  texto: 'Quem faz parte da Expansão. No site a lista sai em ordem alfabética.', vazio: 'Cadastre o primeiro integrante.',
  ordem: [['nome', true]], retrato: true, refs: ['congregacoes'],
  busca: (l) => ler(l, 'nome', 'funcao'),
  linha: (l, nome) => ({ titulo: l.nome, detalhe: [l.funcao, nome('congregacoes', l.congregacao_id)].filter(Boolean).join(' · '), foto: l.foto_id, marcas: l.publicado ? [] : [{ texto: 'Fora do site', tom: 'preto' as const }] }),
  filtros: [{ nome: 'Todos', teste: () => true }, { nome: 'Sem foto', teste: (l) => !l.foto_id }, { nome: 'Fora do site', teste: (l) => !l.publicado }],
  grupos: [
    {
      titulo: 'A pessoa',
      campos: [
        { nome: 'nome', rotulo: 'Nome', tipo: 'texto', max: 120, obrigatorio: true, ajuda: 'Para menores de idade, use só o primeiro nome.' }, { nome: 'funcao', rotulo: 'Função', tipo: 'texto', max: 120, largura: 'meia' },
        { nome: 'congregacao_id', rotulo: 'Congregação', tipo: 'relacao', tabela: 'congregacoes', vazio: 'Não informada', largura: 'meia' }, { nome: 'foto_id', rotulo: 'Foto', tipo: 'imagem' },
      ],
    },
    publicacao('Aparece no site', '/integrantes#', 'nome'),
  ],
  padrao: () => ({ nome: '', funcao: '', congregacao_id: null, foto_id: null, publicado: true, slug: '' }),
  nomeDe: (l) => l.nome, site: (l) => (l.publicado ? `/integrantes#${l.slug}` : null),
  antesDeExcluir: async (l) => {
    const equipes = await listar('departamento_equipe', { campos: 'id', filtro: (q) => q.eq('integrante_id', l.id) });
    return equipes.length ? 'A pessoa também sai das equipes dos departamentos e das escalas.' : 'A pessoa também sai das escalas.';
  },
};

const nomeDoMes = (mes: number) => MESES[mes - 1][0].toUpperCase() + MESES[mes - 1].slice(1);
/** Fevereiro vai até 29: a lista vale para todos os anos. */
const ultimoDia = (mes: number) => diasNoMes(2028, mes);
const esteMes = () => local(new Date()).mes;

const aniversariantes: Recurso = {
  modulo: 'aniversariantes', tabela: 'aniversariantes', um: 'este aniversariante', novo: 'Novo aniversariante', salvo: 'Aniversariante salvo.',
  texto: 'No dia, o site abre com confetes e o nome aparece na página inicial com bexigas em volta. O mês inteiro fica na página Aniversariantes. Basta o dia e o mês: a lista vale para todos os anos.',
  verNoSite: { rotulo: 'Ver a festa', endereco: '/?festa' },
  vazio: 'Cadastre o primeiro aniversariante.',
  ordem: [['mes', true], ['dia', true], ['nome', true]], refs: ['congregacoes'],
  parte: (l) => nomeDoMes(l.mes),
  busca: (l) => `${ler(l, 'nome', 'outra_congregacao')} ${MESES[l.mes - 1]}`,
  linha: (l, nome) => ({ titulo: l.nome, data: { dia: l.dia, mes: l.mes }, detalhe: nome('congregacoes', l.congregacao_id) || l.outra_congregacao, marcas: l.publicado ? [] : [{ texto: 'Fora do site', tom: 'preto' as const }] }),
  filtros: [
    { nome: 'Todos', teste: () => true }, { nome: 'Deste mês', teste: (l) => l.mes === esteMes() },
    { nome: 'Sem congregação', teste: (l) => !l.congregacao_id && !l.outra_congregacao }, { nome: 'Fora do site', teste: (l) => !l.publicado },
  ],
  grupos: (v) => [
    {
      titulo: 'A pessoa',
      campos: [
        { nome: 'nome', rotulo: 'Nome', tipo: 'texto', max: 120, obrigatorio: true, ajuda: 'Para menores de idade, prefira só o primeiro nome.' },
        { nome: 'dia', rotulo: 'Dia', tipo: 'escolha', obrigatorio: true, largura: 'terco', opcoes: [['', 'Escolha o dia'], ...Array.from({ length: v.mes ? ultimoDia(v.mes) : 31 }, (_, i): [string, string] => [String(i + 1), String(i + 1)])] },
        { nome: 'mes', rotulo: 'Mês', tipo: 'escolha', obrigatorio: true, largura: 'terco', opcoes: [['', 'Escolha o mês'], ...MESES.map((_, i): [string, string] => [String(i + 1), nomeDoMes(i + 1)])] },
        { nome: 'congregacao_id', rotulo: 'Congregação', tipo: 'relacao', tabela: 'congregacoes', vazio: 'Outra, ou não informada' },
        { nome: 'outra_congregacao', rotulo: 'Nome da outra congregação', tipo: 'texto', max: 80, quando: (x) => !x.congregacao_id, ajuda: 'Pode ficar vazio.' },
      ],
    },
    { titulo: 'No site', campos: [{ nome: 'publicado', rotulo: 'Aparece no site', tipo: 'sim_nao' }] },
  ],
  padrao: () => ({ nome: '', dia: '', mes: '', congregacao_id: null, outra_congregacao: '', publicado: true }),
  nomeDe: (l) => l.nome, site: (l) => (l.publicado ? `/aniversariantes?mes=${l.mes}` : null),
  // As listas de escolha devolvem texto. Dia que não existe no mês novo fica em branco, para a pessoa escolher de novo.
  derivar: (depois) => {
    const [dia, mes] = [Number(depois.dia), Number(depois.mes)];
    return { ...depois, mes: mes || '', dia: dia && (!mes || dia <= ultimoDia(mes)) ? dia : '' };
  },
  antesDeSalvar: (v) => ({ ...v, nome: v.nome.trim(), outra_congregacao: v.congregacao_id ? '' : (v.outra_congregacao ?? '').trim() }),
};

const galeria: Recurso = {
  modulo: 'galeria', proximo: 'Depois de salvar, você envia as fotos.', tabela: 'albuns', um: 'este álbum', novo: 'Novo álbum', salvo: 'Álbum salvo.',
  texto: 'Os álbuns de fotos do site. Arraste para mudar a ordem.', vazio: 'Crie um álbum e envie as fotos do último encontro.',
  ordem: [['ordem', true]], ordenavel: true,
  busca: (l) => ler(l, 'titulo', 'descricao'),
  linha: (l) => ({ titulo: l.titulo, detalhe: l.data ? dataSimples(l.data) : '', foto: l.capa_id, marcas: seFora(l) }),
  grupos: [
    { titulo: 'O álbum', campos: [{ nome: 'titulo', rotulo: 'Título', tipo: 'texto', max: 120, obrigatorio: true }, { nome: 'data', rotulo: 'Data das fotos', tipo: 'data', largura: 'meia' }, { nome: 'descricao', rotulo: 'Descrição', tipo: 'rico', linhas: 3 }, { nome: 'capa_id', rotulo: 'Capa', tipo: 'imagem', ajuda: 'Sem capa, entra a primeira foto do álbum.' }] },
    publicacao('Álbum no ar', '/galeria#', 'titulo'),
  ],
  padrao: () => ({ titulo: '', data: null, descricao: '', capa_id: null, publicado: true, slug: '' }),
  nomeDe: (l) => l.titulo, site: (l) => (l.publicado ? `/galeria#${l.slug}` : null),
  antesDeExcluir: async () => 'As fotos continuam na biblioteca de mídia.',
  Extras: FotosDoAlbum,
};

const videos: Recurso = {
  modulo: 'videos', tabela: 'videos', um: 'este vídeo', novo: 'Novo vídeo', salvo: 'Vídeo salvo.',
  texto: 'Mensagens da página Vídeos e o repertório que o Adore ensaia.', vazio: 'Cole o endereço de um vídeo do YouTube para começar.',
  ordem: [['ordem', true]], ordenavel: true,
  busca: (l) => ler(l, 'titulo', 'canal', 'grupo'),
  linha: (l) => ({ titulo: l.titulo, detalhe: [l.canal, l.grupo].filter(Boolean).join(' · '), ...(l.capa_id ? { foto: l.capa_id } : { imagem: `https://i.ytimg.com/vi/${l.youtube_id}/mqdefault.jpg` }), marcas: seFora(l) }),
  filtros: [{ nome: 'Mensagens', teste: (l) => l.categoria === 'mensagem' }, { nome: 'Repertório', teste: (l) => l.categoria === 'repertorio' }],
  grupos: [
    {
      titulo: 'O vídeo',
      campos: [
        { nome: 'youtube_id', rotulo: 'Endereço no YouTube', tipo: 'youtube', obrigatorio: true }, { nome: 'titulo', rotulo: 'Título', tipo: 'texto', max: 160, obrigatorio: true }, { nome: 'canal', rotulo: 'Canal ou cantor', tipo: 'texto', max: 120, largura: 'meia' },
        { nome: 'categoria', rotulo: 'Onde aparece', tipo: 'escolha', opcoes: [['mensagem', 'Mensagem', 'Página Vídeos e página inicial'], ['repertorio', 'Repertório', 'Página do departamento, para a equipe ensaiar']] },
        { nome: 'departamento_id', rotulo: 'Departamento', tipo: 'relacao', tabela: 'departamentos', vazio: 'Escolha o departamento', quando: (v) => v.categoria === 'repertorio', largura: 'meia', obrigatorio: true },
        { nome: 'grupo', rotulo: 'Encontro', tipo: 'texto', max: 120, exemplo: 'Ignição Anhanguera, abril', quando: (v) => v.categoria === 'repertorio', largura: 'meia', ajuda: 'Os louvores com o mesmo encontro ficam juntos.' },
        { nome: 'descricao', rotulo: 'Descrição', tipo: 'rico', linhas: 3 }, { nome: 'vertical', rotulo: 'Vídeo em pé, gravado no celular', tipo: 'sim_nao' },
        { nome: 'capa_id', rotulo: 'Capa', tipo: 'imagem', ajuda: 'Sem capa, entra a imagem do próprio YouTube.' }, { nome: 'publicado', rotulo: 'Vídeo no ar', tipo: 'sim_nao' },
      ],
    },
  ],
  padrao: () => ({ youtube_id: '', titulo: '', canal: 'Expansão PG', categoria: 'mensagem', departamento_id: null, grupo: '', descricao: '', vertical: false, capa_id: null, publicado: true }),
  antesDeSalvar: (v) => ({ ...v, youtube_id: idYoutube(v.youtube_id), ...(v.categoria === 'mensagem' ? { grupo: '', departamento_id: null } : {}) }),
  nomeDe: (l) => l.titulo, site: (l) => (l.publicado && l.categoria === 'mensagem' ? '/videos' : null),
  duplicar: (l) => sem(l),
};

const versiculos: Recurso = {
  modulo: 'versiculos', tabela: 'versiculos', um: 'este versículo', novo: 'Novo versículo', salvo: 'Versículo salvo.',
  texto: 'O versículo do dia muda sozinho, um por dia, nesta ordem.', vazio: 'Adicione os versículos que a mocidade vai encontrar no site.',
  ordem: [['ordem', true]], ordenavel: true,
  busca: (l) => ler(l, 'referencia', 'texto'),
  linha: (l) => ({ titulo: l.referencia, detalhe: textoPuro(l.texto, 110), marcas: [...(l.palavras_de_jesus ? [{ texto: 'Palavras de Jesus', tom: 'vermelho' as const }] : []), ...(l.ativo ? [] : [{ texto: 'Desligado', tom: 'preto' as const }])] }),
  grupos: [{
    titulo: 'O versículo', ajuda: 'O site usa a Almeida Revista e Corrigida.',
    campos: [
      { nome: 'texto', rotulo: 'Texto', tipo: 'paragrafo', linhas: 4, obrigatorio: true }, { nome: 'referencia', rotulo: 'Referência', tipo: 'texto', max: 60, obrigatorio: true, largura: 'meia', exemplo: 'Josué 1:9' }, { nome: 'versao', rotulo: 'Tradução', tipo: 'texto', max: 20, largura: 'meia' },
      { nome: 'palavras_de_jesus', rotulo: 'São palavras de Jesus (aparecem em vermelho)', tipo: 'sim_nao' }, { nome: 'ativo', rotulo: 'Entra no versículo do dia', tipo: 'sim_nao' },
    ],
  }],
  padrao: () => ({ texto: '', referencia: '', versao: 'ARC', palavras_de_jesus: false, ativo: true }),
  nomeDe: (l) => l.referencia,
};

const aprendizado: Recurso = {
  modulo: 'aprendizado', proximo: (v) => (v.tipo === 'quiz' ? 'Depois de salvar, você escreve as perguntas.' : ''), tabela: 'estudos', um: 'este estudo', novo: 'Novo estudo', salvo: 'Estudo salvo.',
  texto: 'Estudos, quizzes, apresentações e avaliações. Arraste para mudar a ordem.', vazio: 'Escreva um estudo ou monte um quiz para o próximo encontro.',
  ordem: [['ordem', true]], ordenavel: true,
  busca: (l) => ler(l, 'titulo', 'resumo'),
  linha: (l) => ({ titulo: l.titulo, detalhe: l.resumo, foto: l.capa_id, marcas: [{ texto: TIPOS_DE_ESTUDO[l.tipo as TipoEstudo] }, ...seFora(l)] }),
  grupos: gruposDoEstudo,
  padrao: () => ({ titulo: '', tipo: 'texto', resumo: '', versiculo_texto: '', versiculo_ref: '', capa_id: null, conteudo: structuredClone(MODELOS.texto), publicado: true, slug: '' }),
  derivar: (d, a) => (d.tipo === a.tipo ? d : { ...d, conteudo: { ...structuredClone(MODELOS[d.tipo as TipoEstudo]), ...d.conteudo } }),
  nomeDe: (l) => l.titulo, site: (l) => (l.publicado ? `/aprendizado/${l.slug}` : null),
  duplicar: (l) => ({ ...sem(l), titulo: `${l.titulo} (cópia)`, publicado: false }),
  filhos: { tabela: 'quiz_perguntas', ligacao: 'estudo_id' },
  antesDeExcluir: async (l) => (l.tipo === 'quiz' ? 'Todas as perguntas vão junto.' : ''),
  Extras: PerguntasDoQuiz,
};

const nomeDaPagina = (l: Valores): string => (l.slug === 'inicio' ? 'Página inicial' : l.titulo);
const paginas: Recurso = {
  modulo: 'paginas', tabela: 'paginas', um: 'esta página', novo: 'Nova página', salvo: 'Página salva.',
  texto: 'Textos, fotos e seções de cada página. As páginas novas entram no menu por aqui também.', vazio: '',
  ordem: [['tipo', false], ['titulo', true]], primeiro: (l) => l.slug === 'inicio',
  busca: (l) => `${nomeDaPagina(l)} ${ler(l, 'descricao', 'slug')}`,
  linha: (l) => ({ titulo: nomeDaPagina(l), detalhe: l.slug === 'inicio' ? '/' : `/${l.slug}`, marcas: [...(l.tipo === 'livre' ? [{ texto: 'Criada no painel' }] : []), ...seFora(l)] }),
  grupos: gruposDaPagina,
  aoAbrir: (l) => (l.slug === 'inicio' ? { ...l, conteudo: comAbertura(l.conteudo) } : l),
  padrao: () => ({ titulo: '', tipo: 'livre', conteudo: { texto: '', cor: 'preto' }, blocos: [], descricao: '', capa_id: null, publicado: true, slug: '' }),
  nomeDe: nomeDaPagina, site: (l) => (l.publicado ? (l.slug === 'inicio' ? '/' : `/${l.slug}`) : null),
  duplicar: (l) => (l.tipo === 'livre' ? { ...sem(l), titulo: `${l.titulo} (cópia)`, publicado: false } : {}),
  podeDuplicar: (l) => l.tipo === 'livre',
  podeExcluir: (l) => l.tipo === 'livre',
  Extras: ColocarNoMenu,
};

const QUEM_VE: Record<string, string> = { site: 'Todos, no site', integrantes: 'Quem tem conta', departamentos: 'Só departamentos' };
const avisos: Recurso = {
  modulo: 'avisos', tabela: 'avisos', um: 'este aviso', novo: 'Novo aviso', salvo: 'Aviso salvo.',
  texto: 'Recados para o site inteiro ou só para quem entra no painel.', vazio: 'Escreva o primeiro recado para a mocidade.',
  ordem: [['fixado', false], ['criado_em', false]], refs: ['departamentos'],
  busca: (l) => ler(l, 'titulo', 'texto'),
  linha: (l, nome) => ({
    titulo: l.titulo, detalhe: [QUEM_VE[l.visibilidade], nome('departamentos', l.departamento_id), dataPorExtenso(l.criado_em)].filter(Boolean).join(' · '),
    marcas: [...(l.fixado ? [{ texto: 'Fixado', tom: 'ouro' as const }] : []), ...(l.expira_em && Date.parse(l.expira_em) < agora() ? [{ texto: 'Encerrado', tom: 'preto' as const }] : seFora(l))],
  }),
  filtros: [{ nome: 'No ar', teste: (l) => l.publicado && !(l.expira_em && Date.parse(l.expira_em) < agora()) }, { nome: 'Encerrados e rascunhos', teste: (l) => !l.publicado || Boolean(l.expira_em && Date.parse(l.expira_em) < agora()) }],
  grupos: [
    { titulo: 'O aviso', campos: [{ nome: 'titulo', rotulo: 'Título', tipo: 'texto', max: 120, obrigatorio: true }, { nome: 'texto', rotulo: 'Texto', tipo: 'rico', linhas: 5 }] },
    {
      titulo: 'Quem recebe',
      campos: [
        { nome: 'visibilidade', rotulo: 'Quem vê', tipo: 'escolha', opcoes: [['site', 'Todos', 'Aparece na página inicial do site'], ['integrantes', 'Quem tem conta', 'Só depois de entrar no painel'], ['departamentos', 'Só departamentos', 'Quem tem a função de algum departamento']] },
        { nome: 'departamento_id', rotulo: 'Departamento', tipo: 'relacao', tabela: 'departamentos', vazio: 'Para todos', quando: (v) => v.visibilidade === 'integrantes', ajuda: 'Escolha um para o aviso chegar só a quem é dele.' },
        { nome: 'fixado', rotulo: 'Manter no alto da lista', tipo: 'sim_nao' }, { nome: 'expira_em', rotulo: 'Sai do ar em', tipo: 'datahora', largura: 'meia', ajuda: 'Deixe vazio para ficar até você tirar.' }, { nome: 'publicado', rotulo: 'Aviso no ar', tipo: 'sim_nao' },
      ],
    },
  ],
  padrao: () => ({ titulo: '', texto: '', visibilidade: 'integrantes', departamento_id: null, fixado: false, expira_em: null, publicado: true }),
  antesDeSalvar: (v) => (v.visibilidade === 'integrantes' ? v : { ...v, departamento_id: null }),
  nomeDe: (l) => l.titulo,
};

const materiais: Recurso = {
  modulo: 'materiais', tabela: 'materiais', um: 'este material', novo: 'Novo material', salvo: 'Material salvo.',
  texto: 'Cifras, planilhas, apostilas e links que ficam só dentro do painel.', vazio: 'Os materiais liberados para você aparecem nesta tela.',
  ordem: [['ordem', true], ['titulo', true]], ordenavel: true, refs: ['departamentos'],
  busca: (l) => ler(l, 'titulo', 'categoria', 'descricao', 'arquivo_nome'),
  linha: (l, nome) => ({
    titulo: l.titulo, detalhe: [l.categoria, nome('departamentos', l.departamento_id), l.arquivo ? l.arquivo_nome : l.url.replace(/^https?:\/\/(www\.)?([^/]+).*/, '$2')].filter(Boolean).join(' · '),
    marcas: [...(l.nivel_minimo === 'integrante' ? [] : [{ texto: l.nivel_minimo === 'admin' ? 'Administradores' : 'Só departamentos', tom: 'preto' as const }]), ...seFora(l)],
  }),
  grupos: (_, acesso) => [
    { titulo: 'O material', campos: [{ nome: 'titulo', rotulo: 'Título', tipo: 'texto', max: 160, obrigatorio: true }, { nome: 'descricao', rotulo: 'Descrição', tipo: 'paragrafo', linhas: 3 }, { nome: 'categoria', rotulo: 'Assunto', tipo: 'texto', max: 60, exemplo: 'Cifras', largura: 'meia' }] },
    { titulo: 'Arquivo ou link', ajuda: 'Envie um arquivo de até 50 MB ou cole o link de um que já está na internet.', campos: [{ nome: 'arquivo', rotulo: 'Arquivo', tipo: 'anexo', quando: (v) => !v.url }, { nome: 'url', rotulo: 'Link', tipo: 'link', externo: true, exemplo: 'https://…', quando: (v) => !v.arquivo }] },
    {
      titulo: 'Quem vê',
      campos: [
        { nome: 'nivel_minimo', rotulo: 'Liberado para', tipo: 'escolha', opcoes: [['integrante', 'Quem tem conta'], ['departamento', 'Só departamentos'], ...(acesso.admin ? [['admin', 'Só administradores'] as [string, string]] : [])] },
        { nome: 'departamento_id', rotulo: 'Departamento', tipo: 'relacao', tabela: 'departamentos', vazio: 'Para todos', quando: (v) => v.nivel_minimo === 'integrante', filtro: (l) => acesso.admin || acesso.departamentos.some((d) => d.id === l.id), ajuda: 'Escolha um para só quem é dele, e os administradores, abrirem o material.' },
        { nome: 'publicado', rotulo: 'Material liberado', tipo: 'sim_nao' },
      ],
    },
  ],
  padrao: () => ({ titulo: '', descricao: '', categoria: '', arquivo: '', arquivo_nome: '', bytes: 0, url: '', nivel_minimo: 'integrante', departamento_id: null, publicado: true }),
  antesDeSalvar: (v) => (v.nivel_minimo === 'integrante' ? v : { ...v, departamento_id: null }),
  nomeDe: (l) => l.titulo, abrir: (l) => (l.arquivo || l.url ? () => abrirMaterial(l) : null),
  aoExcluir: async (l) => { if (l.arquivo) await apagarArquivo(l.arquivo); },
  depoisDeSalvar: async (l, antes) => { if (antes?.arquivo && antes.arquivo !== l.arquivo) await banco.storage.from('materiais').remove([antes.arquivo]); },
  semVolta: true,
};

const SITUACOES: Record<string, string> = { pendente: 'Para avaliar', publicado: 'Publicado', rascunho: 'Guardado', recusado: 'Recusado' };
const testemunhos: Recurso = {
  modulo: 'testemunhos', tabela: 'testemunhos', um: 'este testemunho', novo: 'Escrever testemunho', salvo: 'Testemunho salvo.',
  texto: 'O que chega pelo site espera aqui. Só aparece para todos depois que alguém da liderança publica.', vazio: 'Os testemunhos enviados pelo site chegam nesta tela.',
  ordem: [['criado_em', false]],
  busca: (l) => ler(l, 'nome', 'titulo', 'texto'),
  linha: (l) => ({ titulo: l.titulo || `Testemunho de ${l.nome}`, detalhe: [l.nome, dataPorExtenso(l.criado_em)].join(' · '), foto: l.foto_id, marcas: [{ texto: SITUACOES[l.situacao], tom: l.situacao === 'pendente' ? 'ouro' : undefined }] }),
  filtros: ['pendente', 'publicado', 'rascunho', 'recusado'].map((s) => ({ nome: { pendente: 'Para avaliar', publicado: 'Publicados', rascunho: 'Guardados', recusado: 'Recusados' }[s]!, teste: (l) => l.situacao === s })),
  grupos: [
    {
      titulo: 'O testemunho', ajuda: 'Corrija o português sem mudar o que a pessoa quis dizer.',
      campos: [
        { nome: 'nome', rotulo: 'Quem conta', tipo: 'texto', max: 120, obrigatorio: true, largura: 'meia' }, { nome: 'congregacao_id', rotulo: 'Congregação', tipo: 'relacao', tabela: 'congregacoes', vazio: 'Não informada', largura: 'meia' },
        { nome: 'titulo', rotulo: 'Título', tipo: 'texto', max: 120 }, { nome: 'texto', rotulo: 'Testemunho', tipo: 'rico', linhas: 10, obrigatorio: true }, { nome: 'foto_id', rotulo: 'Foto', tipo: 'imagem' },
      ],
    },
    { titulo: 'Decisão', campos: [{ nome: 'situacao', rotulo: 'Situação', tipo: 'escolha', opcoes: [['pendente', 'Para avaliar', 'Ninguém vê no site'], ['publicado', 'Publicado', 'Aparece na página Testemunhos'], ['rascunho', 'Guardado', 'Fica para depois'], ['recusado', 'Recusado', 'Não vai ao ar']] }, { nome: 'contato', rotulo: 'Contato', tipo: 'texto', max: 160, ajuda: 'Só a liderança vê. Fale com a pessoa antes de publicar algo delicado.' }] },
  ],
  padrao: () => ({ nome: '', congregacao_id: null, titulo: '', texto: '', foto_id: null, situacao: 'rascunho', contato: '' }),
  nomeDe: (l) => l.titulo || l.nome, site: (l) => (l.situacao === 'publicado' ? '/testemunhos' : null),
};

const ideias: Recurso = {
  modulo: 'ideias', tabela: 'ideias', um: 'esta ideia', novo: 'Registrar ideia', salvo: 'Ideia salva.',
  texto: 'O que a mocidade sugere pelo site e pelo painel. Responda e publique as que podem inspirar outros.', vazio: 'As ideias enviadas chegam nesta tela.',
  ordem: [['criado_em', false]],
  busca: (l) => ler(l, 'titulo', 'nome', 'texto'),
  linha: (l) => ({ titulo: l.titulo, detalhe: [l.nome, dataPorExtenso(l.criado_em)].filter(Boolean).join(' · '), marcas: [{ texto: SITUACAO_DA_IDEIA[l.situacao], tom: l.situacao === 'nova' ? 'ouro' : undefined }, ...(l.publica ? [{ texto: 'No site', tom: 'preto' as const }] : [])] }),
  filtros: [{ nome: 'Para analisar', teste: (l) => l.situacao === 'nova' || l.situacao === 'em_analise' }, { nome: 'Aprovadas', teste: (l) => l.situacao === 'aprovada' }, { nome: 'Realizadas', teste: (l) => l.situacao === 'realizada' }, { nome: 'Arquivadas', teste: (l) => l.situacao === 'arquivada' }],
  grupos: [
    { titulo: 'A ideia', campos: [{ nome: 'titulo', rotulo: 'Ideia', tipo: 'texto', max: 160, obrigatorio: true }, { nome: 'texto', rotulo: 'Como funcionaria', tipo: 'rico', linhas: 6 }, { nome: 'nome', rotulo: 'De quem é', tipo: 'texto', max: 120, largura: 'meia' }, { nome: 'contato', rotulo: 'Contato', tipo: 'texto', max: 160, largura: 'meia', ajuda: 'Só a liderança vê.' }] },
    {
      titulo: 'Decisão',
      campos: [
        { nome: 'situacao', rotulo: 'Situação', tipo: 'escolha', opcoes: Object.entries(SITUACAO_DA_IDEIA) }, { nome: 'resposta', rotulo: 'Resposta da liderança', tipo: 'rico', linhas: 4, ajuda: 'Quem enviou pelo painel lê aqui dentro. Se a ideia for publicada, a resposta aparece junto.' },
        { nome: 'publica', rotulo: 'Mostrar no site', tipo: 'sim_nao', ajuda: 'Aparece com o nome de quem enviou, sem o contato.', quando: (v) => v.situacao !== 'arquivada' },
      ],
    },
  ],
  padrao: () => ({ titulo: '', texto: '', nome: '', contato: '', situacao: 'nova', resposta: '', publica: false }),
  nomeDe: (l) => l.titulo, site: (l) => (l.publica && l.situacao !== 'arquivada' ? '/ideias' : null),
};

const escalas: Recurso = {
  modulo: 'escalas', proximo: 'Depois de salvar, você escolhe as pessoas.', tabela: 'escalas', um: 'esta escala', novo: 'Nova escala', salvo: 'Escala salva.',
  texto: 'Monte a escala, e cada pessoa confirma pelo próprio acesso.', vazio: 'Monte a escala do próximo culto.',
  ordem: [['inicio', true]], refs: ['departamentos'],
  busca: (l) => ler(l, 'titulo', 'observacoes'),
  linha: (l, nome) => ({ titulo: l.titulo, data: l.inicio, detalhe: [`${diaDaSemana(l.inicio)}, ${hora(l.inicio)}`, nome('departamentos', l.departamento_id)].filter(Boolean).join(' · '), marcas: seFora(l) }),
  filtros: [{ nome: 'Próximas', teste: (l) => Date.parse(l.inicio) > agora() - DIA / 2 }, { nome: 'Passadas', teste: (l) => Date.parse(l.inicio) <= agora() - DIA / 2, inverter: true }],
  grupos: [{
    titulo: 'A escala',
    campos: [
      { nome: 'titulo', rotulo: 'Nome', tipo: 'texto', max: 120, obrigatorio: true, exemplo: 'Louvor do Culto Expansão' }, { nome: 'inicio', rotulo: 'Dia e hora', tipo: 'datahora', obrigatorio: true, largura: 'meia', ajuda: 'Horário de Brasília.' },
      { nome: 'departamento_id', rotulo: 'Departamento', tipo: 'relacao', tabela: 'departamentos', vazio: 'Todos', largura: 'meia' },
      { nome: 'evento_id', rotulo: 'Evento', tipo: 'relacao', tabela: 'eventos', vazio: 'Nenhum evento', ordem: [['inicio', true]], nomeDe: (l) => `${l.titulo} (${dataPorExtenso(l.inicio)})`, filtro: (l) => fimDoEvento(l) > agora() },
      { nome: 'observacoes', rotulo: 'Observações', tipo: 'rico', linhas: 3 }, { nome: 'publicado', rotulo: 'Liberada para a equipe ver', tipo: 'sim_nao' },
    ],
  }],
  padrao: () => ({ titulo: '', inicio: null, departamento_id: null, evento_id: null, observacoes: '', publicado: true }),
  nomeDe: (l) => l.titulo,
  duplicar: (l) => ({ ...sem(l), inicio: maisSeteDias(l.inicio), evento_id: null }),
  filhos: { tabela: 'escala_itens', ligacao: 'escala_id', limpar: { resposta: 'pendente', motivo: '', respondido_em: null } },
  Extras: PessoasDaEscala,
};

const grupos: Recurso = {
  modulo: 'grupos', tabela: 'grupos', um: 'este grupo', novo: 'Novo grupo', salvo: 'Grupo salvo.',
  texto: '', vazio: '', ordem: [['ordem', true]], busca: (l) => ler(l, 'nome', 'descricao'),
  linha: (l) => ({ titulo: l.nome, detalhe: l.descricao, foto: l.capa_id }),
  grupos: [{
    titulo: 'O grupo',
    campos: [
      { nome: 'nome', rotulo: 'Nome', tipo: 'texto', max: 80, obrigatorio: true }, { nome: 'descricao', rotulo: 'Para que serve', tipo: 'paragrafo', linhas: 3, max: 300 }, { nome: 'capa_id', rotulo: 'Capa', tipo: 'imagem' },
      { nome: 'aberto', rotulo: 'Qualquer integrante pode entrar', tipo: 'sim_nao', ajuda: 'Desligado, só entra quem você colocar.' }, { nome: 'publicado', rotulo: 'Grupo ativo', tipo: 'sim_nao' },
    ],
  }],
  padrao: () => ({ nome: '', descricao: '', capa_id: null, aberto: true, publicado: true }),
  nomeDe: (l) => l.nome,
  antesDeExcluir: async () => 'Os recados do mural vão junto e não dá para recuperar.',
};

export const RECURSOS: Record<string, Recurso> = { eventos, congregacoes, departamentos, integrantes, aniversariantes, galeria, videos, versiculos, aprendizado, paginas, avisos, materiais, testemunhos, ideias, escalas, grupos };
