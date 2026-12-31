/**
 * Abertura aprovada da página inicial. É o que o site mostra enquanto o painel não guarda outro valor,
 * e é o que o painel mostra preenchido quando alguém abre a página inicial para editar.
 */
export const ABERTURA = {
  capa_nome: 'Expansão Praia Grande',
  capa_titulo: 'Uma geração\nem _movimento._',
  capa_texto: 'Somos a mocidade da Igreja Pentecostal Deus é Amor. Doze congregações de Praia Grande e Mongaguá unidas em Cristo.',
  capa_botao: 'Ver agenda',
  capa_botao_url: '/eventos',
  capa_filme: 'Assistir ao filme',
};

type Textos = Record<string, any>;

/** O conteúdo da página com os textos aprovados no lugar do que ainda não foi preenchido. */
export function comAbertura<T extends Textos>(conteudo: T): T & typeof ABERTURA {
  const guardados = Object.fromEntries(Object.entries(conteudo).filter(([, v]) => v !== undefined && v !== null));
  return { ...ABERTURA, ...guardados } as T & typeof ABERTURA;
}

/** Quebra o título em linhas e separa o trecho entre sublinhados, que aparece em itálico amarelo. */
export function linhasDoTitulo(titulo: string): { texto: string; realce: boolean }[][] {
  return titulo.split('\n').map((l) => l.trim()).filter(Boolean)
    .map((l) => l.split(/(_[^_]+_)/).filter(Boolean).map((t) => (/^_[^_]+_$/.test(t) ? { texto: t.slice(1, -1), realce: true } : { texto: t, realce: false })));
}

/** As partes da página inicial, na ordem em que aparecem. Entram no menu "Mais" e no menu do celular. */
export function partesDoInicio(c: Textos): { id: string; nome: string }[] {
  return [
    { id: 'palavra', nome: 'Versículo' },
    { id: 'quem-somos', nome: c.quem_titulo },
    { id: 'eventos', nome: c.eventos_titulo },
    { id: 'congregacoes', nome: c.congregacoes_titulo },
    { id: 'pessoas', nome: c.pessoas_titulo },
    { id: 'filme', nome: c.filme_titulo },
    { id: 'videos', nome: c.videos_titulo },
    { id: 'aprendizado', nome: c.aprendizado_titulo },
    { id: 'participe', nome: c.testemunhos_titulo },
  ].filter((p) => p.nome);
}
