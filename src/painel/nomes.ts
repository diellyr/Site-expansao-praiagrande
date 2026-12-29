import type { Linha } from './dados';

const repetidos = (textos: string[]) => new Set(textos.filter((t, i) => textos.indexOf(t) !== i));

/** Rótulos para uma lista de escolha. Nome repetido ganha a função e, se ainda empatar, um número. */
export function rotular(linhas: Linha[], nomeDe: (l: Linha) => string = (l) => l.nome ?? l.titulo): Map<string, string> {
  const nomes = linhas.map(nomeDe);
  const iguais = repetidos(nomes);
  const comFuncao = linhas.map((l, i) => (iguais.has(nomes[i]) && l.funcao ? `${nomes[i]} (${l.funcao})` : nomes[i]));
  const empatados = repetidos(comFuncao);
  const vistos = new Map<string, number>();
  return new Map(linhas.map((l, i) => {
    const rotulo = comFuncao[i];
    if (!empatados.has(rotulo)) return [l.id, rotulo];
    vistos.set(rotulo, (vistos.get(rotulo) ?? 0) + 1);
    return [l.id, `${rotulo} ${vistos.get(rotulo)}`];
  }));
}
