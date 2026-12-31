/** Função de quem entra: 'admin', 'integrante' ou o id de um departamento. Cada departamento tem a sua. */
export type Papel = string;
export type Nivel = 0 | 1 | 2;

export interface Modulo {
  chave: string;
  nome: string;
  secao: 'Site' | 'Mocidade' | 'Administração';
  /** Só administradores. Não entra na tela de permissões. */
  soAdmin?: boolean;
  /** O que "vê" e "edita" querem dizer neste módulo, para a tela de permissões. */
  ver?: string;
  editar?: string;
  /** Módulos em que apenas ver não faz sentido. */
  semVer?: boolean;
  /** Módulos em que não há nada para editar. */
  soVer?: boolean;
}

/** Lista única de módulos: monta o menu, protege cada tela e alimenta a tela de permissões. */
export const MODULOS: Modulo[] = [
  { chave: 'paginas', nome: 'Páginas', secao: 'Site', ver: 'Consulta os textos das páginas', editar: 'Muda textos, imagens e seções, e cria páginas' },
  { chave: 'menu', nome: 'Menu do site', secao: 'Site', ver: 'Consulta o menu', editar: 'Muda os itens e a ordem do menu' },
  { chave: 'eventos', nome: 'Eventos', secao: 'Site', ver: 'Consulta a agenda', editar: 'Cria e muda eventos, e vê quem confirmou presença' },
  { chave: 'congregacoes', nome: 'Congregações', secao: 'Site', ver: 'Consulta a lista', editar: 'Muda endereços, dias e fotos' },
  { chave: 'departamentos', nome: 'Departamentos', secao: 'Site', ver: 'Consulta todos e edita só o seu', editar: 'Edita todos os departamentos e equipes' },
  { chave: 'integrantes', nome: 'Integrantes', secao: 'Site', ver: 'Consulta a lista', editar: 'Muda nomes, fotos e funções' },
  { chave: 'aniversariantes', nome: 'Aniversariantes', secao: 'Site', ver: 'Consulta a lista', editar: 'Inclui, muda e exclui nomes e datas' },
  { chave: 'galeria', nome: 'Galeria', secao: 'Site', ver: 'Consulta os álbuns', editar: 'Cria álbuns e envia fotos' },
  { chave: 'videos', nome: 'Vídeos', secao: 'Site', ver: 'Consulta os vídeos', editar: 'Adiciona e muda vídeos' },
  { chave: 'transicoes', nome: 'Fotos e transições', secao: 'Site', soAdmin: true },
  { chave: 'versiculos', nome: 'Versículos', secao: 'Site', ver: 'Consulta os versículos', editar: 'Escolhe os versículos do dia' },
  { chave: 'aprendizado', nome: 'Aprendizado', secao: 'Site', ver: 'Consulta os estudos', editar: 'Cria estudos, quizzes e perguntas' },
  { chave: 'avisos', nome: 'Avisos', secao: 'Mocidade', ver: 'Recebe os avisos', editar: 'Escreve avisos para o site e para a mocidade' },
  { chave: 'escalas', nome: 'Escalas', secao: 'Mocidade', ver: 'Vê as escalas e confirma a sua', editar: 'Monta as escalas' },
  { chave: 'grupos', nome: 'Grupos', secao: 'Mocidade', ver: 'Participa dos grupos', editar: 'Cria grupos e modera os murais' },
  { chave: 'materiais', nome: 'Materiais', secao: 'Mocidade', ver: 'Baixa os materiais liberados', editar: 'Envia materiais e escolhe quem vê' },
  { chave: 'testemunhos', nome: 'Testemunhos', secao: 'Mocidade', ver: 'Lê os testemunhos recebidos', editar: 'Aprova, corrige e publica' },
  { chave: 'ideias', nome: 'Banco de ideias', secao: 'Mocidade', ver: 'Envia ideias e lê as aprovadas', editar: 'Analisa, responde e publica' },
  { chave: 'mensagens', nome: 'Mensagens', secao: 'Mocidade', ver: 'Lê as mensagens e pedidos de oração', editar: 'Lê, anota e arquiva' },
  { chave: 'midias', nome: 'Biblioteca de mídia', secao: 'Administração', ver: '', editar: 'Envia e troca fotos, músicas e arquivos', semVer: true },
  { chave: 'observabilidade', nome: 'Observabilidade', secao: 'Administração', ver: 'Vê quantas pessoas visitam o site e o que elas procuram', soVer: true },
  { chave: 'usuarios', nome: 'Usuários', secao: 'Administração', soAdmin: true },
  { chave: 'permissoes', nome: 'Permissões', secao: 'Administração', soAdmin: true },
  { chave: 'configuracoes', nome: 'Configurações', secao: 'Administração', soAdmin: true },
  { chave: 'historico', nome: 'Histórico', secao: 'Administração', soAdmin: true },
  { chave: 'saude', nome: 'Saúde do banco', secao: 'Administração', soAdmin: true },
];

export const SECOES = ['Site', 'Mocidade', 'Administração'] as const;
/** As funções que não são de um departamento. As outras têm o nome dele. */
export const FUNCOES_FIXAS: Record<Papel, string> = { admin: 'Administrador', integrante: 'Integrante' };
export const moduloDe = (chave: string) => MODULOS.find((m) => m.chave === chave);

/** Nome de cada tabela no histórico. */
export const NOME_DA_TABELA: Record<string, string> = {
  midias: 'Biblioteca de mídia', configuracoes: 'Configurações', paginas: 'Páginas', menu_itens: 'Menu do site', versiculos: 'Versículos',
  congregacoes: 'Congregações', integrantes: 'Integrantes', aniversariantes: 'Aniversariantes', departamentos: 'Departamentos', departamento_equipe: 'Equipe do departamento',
  eventos: 'Eventos', albuns: 'Galeria', album_fotos: 'Fotos do álbum', videos: 'Vídeos', estudos: 'Aprendizado', quiz_perguntas: 'Perguntas do quiz',
  perfis: 'Usuários', permissoes: 'Permissões', testemunhos: 'Testemunhos', ideias: 'Banco de ideias', mensagens: 'Mensagens', avisos: 'Avisos',
  escalas: 'Escalas', escala_itens: 'Pessoas da escala', grupos: 'Grupos', materiais: 'Materiais', solicitacoes_acesso: 'Pedidos de senha',
};
