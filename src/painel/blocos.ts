import type { TipoBloco } from '../dominio/tipos';
import type { Campo, Valores } from './formulario/tipos';
import { FOTOS } from './movimento';

const COR: Campo = { nome: 'cor', rotulo: 'Fundo', tipo: 'cor' };
const TITULO: Campo = { nome: 'titulo', rotulo: 'Título', tipo: 'texto', max: 120 };

/** Seções que podem ser montadas em qualquer página. */
export const BLOCOS: Record<TipoBloco, { nome: string; explicacao: string; campos: Campo[]; padrao: Valores }> = {
  texto: { nome: 'Texto', explicacao: 'Título e texto corrido', padrao: { titulo: '', texto: '', cor: 'branco' }, campos: [TITULO, { nome: 'texto', rotulo: 'Texto', tipo: 'rico', obrigatorio: true }, COR] },
  texto_imagem: {
    nome: 'Texto com foto', explicacao: 'Texto de um lado e foto do outro', padrao: { titulo: '', texto: '', midia_id: null, lado: 'esquerda', cor: 'branco' },
    campos: [TITULO, { nome: 'texto', rotulo: 'Texto', tipo: 'rico', obrigatorio: true }, { nome: 'midia_id', rotulo: 'Foto', tipo: 'imagem', obrigatorio: true }, { nome: 'lado', rotulo: 'Lado da foto', tipo: 'escolha', opcoes: [['esquerda', 'Esquerda'], ['direita', 'Direita']], largura: 'meia' }, COR],
  },
  imagem: {
    nome: 'Foto', explicacao: 'Uma foto grande, com ou sem legenda', padrao: { midia_id: null, legenda: '', largura: 'normal', cor: 'branco' },
    campos: [{ nome: 'midia_id', rotulo: 'Foto', tipo: 'imagem', obrigatorio: true }, { nome: 'legenda', rotulo: 'Legenda', tipo: 'texto', max: 200 }, { nome: 'largura', rotulo: 'Tamanho', tipo: 'escolha', opcoes: [['normal', 'Com margem'], ['cheia', 'De ponta a ponta']], largura: 'meia' }, COR],
  },
  galeria: { nome: 'Galeria', explicacao: 'Várias fotos que abrem em tela cheia', padrao: { titulo: '', midias: [], modo: '', cor: 'branco' }, campos: [TITULO, { nome: 'midias', rotulo: 'Fotos', tipo: 'imagens', obrigatorio: true }, { nome: 'modo', rotulo: 'Jeito de mostrar', tipo: 'escolha', opcoes: [['', 'O mesmo da galeria do site'], ...FOTOS.map(([chave, nome]): [string, string] => [chave, nome])], largura: 'meia' }, COR] },
  video: {
    nome: 'Vídeo', explicacao: 'Um vídeo do YouTube', padrao: { youtube: '', titulo: '', texto: '', midia_id: null, vertical: false, cor: 'preto' },
    campos: [{ nome: 'youtube', rotulo: 'Endereço no YouTube', tipo: 'youtube', obrigatorio: true }, TITULO, { nome: 'texto', rotulo: 'Texto ao lado', tipo: 'rico', linhas: 3 }, { nome: 'midia_id', rotulo: 'Capa', tipo: 'imagem', ajuda: 'Sem capa, entra a imagem do próprio YouTube.' }, { nome: 'vertical', rotulo: 'Vídeo em pé, gravado no celular', tipo: 'sim_nao' }, COR],
  },
  versiculo: { nome: 'Versículo', explicacao: 'Um trecho da Bíblia em destaque', padrao: { texto: '', referencia: '', palavras_de_jesus: false, cor: 'papel' }, campos: [{ nome: 'texto', rotulo: 'Versículo', tipo: 'paragrafo', linhas: 4, obrigatorio: true }, { nome: 'referencia', rotulo: 'Referência', tipo: 'texto', exemplo: 'João 3:16', obrigatorio: true }, { nome: 'palavras_de_jesus', rotulo: 'São palavras de Jesus (aparecem em vermelho)', tipo: 'sim_nao' }, COR] },
  destaque: { nome: 'Frase em destaque', explicacao: 'Uma frase curta em letras enormes', padrao: { texto: '', cor: 'ouro' }, campos: [{ nome: 'texto', rotulo: 'Frase', tipo: 'paragrafo', linhas: 2, max: 160, obrigatorio: true }, COR] },
  botao: { nome: 'Botão', explicacao: 'Um convite com link', padrao: { texto: '', rotulo: '', url: '', cor: 'ouro' }, campos: [{ nome: 'texto', rotulo: 'Texto ao lado', tipo: 'paragrafo', linhas: 2, max: 240 }, { nome: 'rotulo', rotulo: 'Texto do botão', tipo: 'texto', max: 40, obrigatorio: true, largura: 'meia' }, { nome: 'url', rotulo: 'Para onde vai', tipo: 'link', obrigatorio: true, largura: 'meia' }, COR] },
};
export const ORDEM_DOS_BLOCOS = Object.keys(BLOCOS) as TipoBloco[];
