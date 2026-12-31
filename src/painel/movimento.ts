import { FOTOS_POR_LINHA, lerMovimento, VIDEOS_POR_LINHA, type Entrada, type Forca, type Limites, type ModoDeFotos, type ModoDeVideos, type Mostra, type Troca } from '../dominio/movimento';

/** Nome e explicação de cada escolha, como o administrador lê em Fotos e transições e no histórico. */
export type Opcao<T extends string> = readonly [chave: T, nome: string, explica: string];

export const FOTOS: Opcao<ModoDeFotos>[] = [
  ['mosaico', 'Mosaico', 'Fotos inteiras, encaixadas sem nenhum corte.'],
  ['linhas', 'Linhas em destaque', 'Em cada linha, uma foto maior que as outras.'],
  ['editorial', 'Editorial', 'Grandes e pequenas, como numa revista.'],
  ['quadrados', 'Quadrados', 'Todas do mesmo tamanho.'],
  ['retratos', 'Retratos', 'Todas em pé, do mesmo tamanho.'],
  ['carrossel', 'Carrossel', 'Uma por vez, com as vizinhas dos lados.'],
  ['faixa', 'Faixa', 'Uma fila que corre de lado.'],
  ['destaque', 'Destaque com miniaturas', 'Uma grande e as outras embaixo, para escolher.'],
];

export const VIDEOS: Opcao<ModoDeVideos>[] = [
  ['grade', 'Grade', 'As capas lado a lado, com o nome embaixo.'],
  ['linhas', 'Linhas em destaque', 'Em cada linha, uma capa maior que as outras.'],
  ['carrossel', 'Carrossel', 'Um por vez, com os vizinhos dos lados.'],
  ['faixa', 'Faixa', 'Uma fila que corre de lado.'],
  ['destaque', 'Destaque com miniaturas', 'Um grande e os outros embaixo, para escolher.'],
];

export const ENTRADAS: Opcao<Entrada>[] = [
  ['cortina', 'Cortina', 'A foto se abre de cima para baixo.'],
  ['aproximar', 'Aproximar', 'Cresce até o tamanho dela.'],
  ['subir', 'Subir', 'Sobe de leve até o lugar.'],
  ['dissolver', 'Dissolver', 'Surge aos poucos, sem sair do lugar.'],
  ['nenhuma', 'Sem efeito', 'Já está pronta quando a página chega nela.'],
];

export const TROCAS: Opcao<Troca>[] = [
  ['deslizar', 'Deslizar', 'Uma sai de lado enquanto a outra chega.'],
  ['dissolver', 'Dissolver', 'Uma se desfaz na outra.'],
  ['aproximar', 'Aproximar', 'A que sai vem para perto e a outra surge atrás.'],
  ['cortina', 'Cortina', 'A foto nova cobre a anterior, de um lado ao outro.'],
  ['nenhuma', 'Sem efeito', 'Troca na hora.'],
];

export const FORCAS: Opcao<Forca>[] = [
  ['marcante', 'Marcante', 'Títulos, fotos e fundos acompanham a rolagem.'],
  ['discreto', 'Discreto', 'Os mesmos movimentos, menores e mais rápidos.'],
  ['parado', 'Parado', 'Nada se mexe. As páginas já abrem prontas.'],
];

const nomeDe = <T extends string>(opcoes: Opcao<T>[], chave: T) => opcoes.find(([k]) => k === chave)![1];
const jeito = <M extends string>(opcoes: Opcao<M>[], limites: Limites<M>, m: Mostra<M>) => nomeDe(opcoes, m.modo) + (limites[m.modo] ? `, ${m.linha} por linha` : '');

/** As escolhas guardadas em palavras, para o histórico dizer o que mudou. `nomes`: título de cada álbum pelo id. */
export function porEscrito(guardado: unknown, nomes: ReadonlyMap<unknown, string>): Record<string, string> {
  const m = lerMovimento(guardado);
  return {
    'jeito das fotos': jeito(FOTOS, FOTOS_POR_LINHA, m.fotos),
    'jeito dos vídeos': jeito(VIDEOS, VIDEOS_POR_LINHA, m.videos),
    'como as fotos aparecem': nomeDe(ENTRADAS, m.entrada),
    'como uma foto dá lugar à outra': nomeDe(TROCAS, m.troca),
    'passar sozinho': m.sozinho ? 'sim' : 'não',
    'movimento do site': nomeDe(FORCAS, m.forca),
    ...Object.fromEntries(Object.entries(m.albuns).map(([id, a]) => [`álbum ${nomes.get(id) ?? 'excluído'}`, jeito(FOTOS, FOTOS_POR_LINHA, a)])),
  };
}
