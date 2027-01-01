export type Origem = 'site' | 'storage' | 'externo';

export interface Midia {
  id: string;
  caminho: string;
  origem: Origem;
  tipo: 'imagem' | 'audio' | 'video' | 'arquivo';
  ext: string;
  larguras: number[];
  w: number;
  h: number;
  alt: string;
  foco: [number, number];
  cor: string;
}

export interface Config {
  nome: string;
  slogan: string;
  igreja: string;
  descricao: string;
  email: string;
  instagram: string;
  youtube: string;
  whatsapp: string;
  agenda_google: string;
  aparecer_no_google: boolean;
  aviso_topo: string;
  aviso_topo_url: string;
  musica_titulo: string;
  musica_url: string;
  filme_url: string;
  filme_capa: string;
  imagem_compartilhar: string;
  /** Escolhas da tela Fotos e transições. Quem lê é dominio/movimento.ts. */
  movimento?: unknown;
}

export interface ItemMenu {
  id: string;
  rotulo: string;
  url: string;
  pai_id: string | null;
  ordem: number;
  visivel: boolean;
  nova_aba: boolean;
}

export type TipoBloco = 'texto' | 'texto_imagem' | 'imagem' | 'galeria' | 'video' | 'versiculo' | 'destaque' | 'botao';

export interface Bloco {
  id: string;
  tipo: TipoBloco;
  [campo: string]: unknown;
}

export interface Pagina {
  id: string;
  slug: string;
  titulo: string;
  descricao: string;
  tipo: 'sistema' | 'livre';
  conteudo: Record<string, any>;
  blocos: Bloco[];
  capa_id: string | null;
  publicado: boolean;
}

export interface Versiculo {
  id: string;
  texto: string;
  referencia: string;
  versao: string;
  palavras_de_jesus: boolean;
  tema: string;
  ordem: number;
  ativo: boolean;
}

export interface Congregacao {
  id: string;
  slug: string;
  nome: string;
  endereco: string;
  bairro: string;
  cidade: string;
  uf: string;
  cep: string;
  dia_mocidade: string;
  horarios: string;
  descricao: string;
  lat: number | null;
  lng: number | null;
  capa_id: string | null;
  /** A foto mostra a fachada, e não um culto ou o interior. */
  capa_fachada: boolean;
  /** A frente da igreja no Google Street View. */
  vista_rua: string;
  ordem: number;
  publicado: boolean;
}

export interface Integrante {
  id: string;
  slug: string;
  nome: string;
  funcao: string;
  foto_id: string | null;
  congregacao_id: string | null;
  ordem: number;
  publicado: boolean;
}

/** Só dia e mês: o site não guarda nem mostra a idade de ninguém. */
export interface Aniversariante {
  id: string;
  nome: string;
  dia: number;
  mes: number;
  congregacao_id: string | null;
  outra_congregacao: string;
  publicado: boolean;
}

export interface Departamento {
  id: string;
  slug: string;
  nome: string;
  pai_id: string | null;
  lema: string;
  descricao: string;
  /** Texto comprido da página, em partes abertas por "# Título". */
  texto: string;
  versiculo_ref: string;
  versiculo_texto: string;
  palavras_de_jesus: boolean;
  logo: string;
  logo_id: string | null;
  capa_id: string | null;
  ordem: number;
  publicado: boolean;
}

export interface MembroEquipe {
  id: string;
  departamento_id: string;
  integrante_id: string | null;
  nome: string | null;
  foto_id: string | null;
  funcao: string;
  lider: boolean;
  ordem: number;
}

export type TipoEvento = 'culto' | 'ignicao' | 'imersao' | 'vigilia' | 'flow' | 'especial';

export interface Evento {
  id: string;
  slug: string;
  titulo: string;
  tipo: TipoEvento;
  descricao: string;
  preletor: string;
  inicio: string;
  fim: string | null;
  congregacao_id: string | null;
  local_nome: string;
  endereco: string;
  cidade: string;
  lat: number | null;
  lng: number | null;
  online: boolean;
  link: string;
  capa_id: string | null;
  destaque: boolean;
  cancelado: boolean;
  publicado: boolean;
}

export interface Foto {
  id: string;
  midia_id: string;
  legenda: string;
  ordem: number;
}

export interface Album {
  id: string;
  slug: string;
  titulo: string;
  descricao: string;
  data: string | null;
  capa_id: string | null;
  ordem: number;
  publicado: boolean;
  fotos: Foto[];
}

export interface Video {
  id: string;
  youtube_id: string;
  titulo: string;
  canal: string;
  descricao: string;
  categoria: 'mensagem' | 'repertorio';
  grupo: string;
  departamento_id: string | null;
  /** Gravado em pé, no formato do celular. */
  vertical: boolean;
  capa_id: string | null;
  ordem: number;
  publicado: boolean;
}

export interface Testemunho {
  id: string;
  nome: string;
  titulo: string;
  texto: string;
  congregacao_id: string | null;
  foto_id: string | null;
  publicado_em: string | null;
}

export interface Ideia {
  id: string;
  nome: string;
  titulo: string;
  texto: string;
  situacao: string;
  resposta: string;
  criado_em: string;
}

export interface Aviso {
  id: string;
  titulo: string;
  texto: string;
  fixado: boolean;
  expira_em: string | null;
  criado_em: string;
}

export type TipoEstudo = 'quiz' | 'slides' | 'avaliacao' | 'texto';

export interface Estudo {
  id: string;
  slug: string;
  titulo: string;
  resumo: string;
  tipo: TipoEstudo;
  versiculo_texto: string;
  versiculo_ref: string;
  capa_id: string | null;
  ordem: number;
  publicado: boolean;
  total_perguntas: number;
}

export interface Pergunta {
  id: string;
  numero: number;
  nivel: 'facil' | 'dificil';
  contexto: string;
  pergunta: string;
  opcoes: string[];
  correta: number;
  referencia: string;
}

export interface EstudoCompleto extends Estudo {
  conteudo: Record<string, any>;
  perguntas: Pergunta[];
}

export interface Conteudo {
  versao: string;
  config: Config;
  menu: ItemMenu[];
  paginas: Pagina[];
  versiculos: Versiculo[];
  midias: Midia[];
  congregacoes: Congregacao[];
  integrantes: Integrante[];
  /** Fica só no banco: a cópia embutida no site não leva nomes nem datas. */
  aniversariantes?: Aniversariante[];
  departamentos: Departamento[];
  equipe: MembroEquipe[];
  eventos: Evento[];
  albuns: Album[];
  videos: Video[];
  testemunhos: Testemunho[];
  ideias: Ideia[];
  avisos: Aviso[];
  estudos: Estudo[];
}
