import { useMemo, useState } from 'react';
import { local, MESES_CURTOS } from '../../dominio/datas';
import { usarAcesso } from '../acesso';
import { moduloDe } from '../catalogo';
import { listar, ordenar, usarDados, usarTabela, type Linha } from '../dados';
import { Miniatura } from '../midias';
import type { DiaDoAno, NomeDe, Recurso, ResumoDeLinha } from '../recursos/tipos';
import { Elo } from '../rota';
import { avisarErro, Botao, BotaoIcone, Busca, Cabecalho, Carregando, combina, Falha, Filtros, Icone, Marca, Ordenavel, usarOrdem, Vazio } from '../ui';

/** Dia grande e mês, como na agenda do site. Data que se repete todo ano aparece sem o ano. */
export function BlocoData({ quando }: { quando: string | DiaDoAno }) {
  const d: DiaDoAno & { ano?: number } = typeof quando === 'string' ? local(quando) : quando;
  return <span className="bloco-data"><b>{d.dia}</b>{MESES_CURTOS[d.mes - 1]}{d.ano && <small>{d.ano}</small>}</span>;
}

function DentroDaLinha({ r, retrato }: { r: ResumoDeLinha; retrato?: boolean }) {
  return (
    <>
      {r.data ? <BlocoData quando={r.data} /> : r.imagem ? <img className="mini" src={r.imagem} alt="" loading="lazy" /> : r.foto !== undefined && <Miniatura id={r.foto} letra={r.titulo} className={retrato ? 'retrato' : ''} />}
      <span className="linha-texto"><b>{r.titulo}</b>{r.detalhe && <small>{r.detalhe}</small>}</span>
      {r.marcas && r.marcas.length > 0 && <span className="linha-marcas">{r.marcas.map((m) => <Marca key={m.texto} tom={m.tom}>{m.texto}</Marca>)}</span>}
    </>
  );
}

export function Lista({ recurso: r }: { recurso: Recurso }) {
  const acesso = usarAcesso();
  const { dados, erro, recarregar } = usarDados(r.tabela, () => listar(r.tabela, { ordem: r.ordem }));
  // A quantidade de tabelas ligadas é fixa em cada recurso, e a tela é remontada quando o recurso muda.
  const ligadas = (r.refs ?? []).map((t) => usarTabela(t));
  const nome: NomeDe = (tabela, id) => { const l = id ? ligadas[(r.refs ?? []).indexOf(tabela)]?.find((x) => x.id === id) : undefined; return l?.nome ?? l?.titulo ?? ''; };
  const [procura, setProcura] = useState('');
  const [filtro, setFiltro] = useState(0);
  const [itens, setItens] = usarOrdem(dados);

  const total = (i: number) => itens.filter(r.filtros![i].teste).length;
  const vistos = useMemo(() => {
    const f = r.filtros?.[filtro];
    const l = itens.filter((x) => (procura ? combina(r.busca(x), procura) : !f || f.teste(x)));
    if (r.primeiro) return [...l.filter(r.primeiro), ...l.filter((x) => !r.primeiro!(x))];
    return !procura && f?.inverter ? [...l].reverse() : l;
  }, [itens, filtro, procura, r]);

  const partes = useMemo(() => {
    const m = new Map<string, Linha[]>();
    if (r.parte) for (const l of vistos) m.set(r.parte(l), [...(m.get(r.parte(l)) ?? []), l]);
    return [...m];
  }, [vistos, r]);

  const modulo = moduloDe(r.modulo)!;
  const podeCriar = acesso.nivel(r.modulo) === 2;
  const arrasta = r.ordenavel && acesso.nivel(r.modulo) === 2 && !procura && vistos.length > 1;
  const soltar = async (novos: Linha[]) => {
    // Com um filtro ligado, os itens escondidos continuam onde estavam.
    const fila = [...novos];
    const ids = new Set(novos.map((x) => x.id));
    const todos = itens.map((x) => (ids.has(x.id) ? fila.shift()! : x));
    setItens(todos);
    try { await ordenar(r.tabela, todos.map((x) => x.id)); } catch (e) { avisarErro(e); recarregar(); }
  };

  const conteudo = (l: Linha) => {
    const resumo = r.linha(l, nome);
    const dentro = <DentroDaLinha r={resumo} retrato={r.retrato} />;
    const site = r.site?.(l);
    const abrir = r.abrir?.(l);
    const editavel = acesso.nivel(r.modulo) === 2 || r.podeEditar?.(l, acesso);
    return (
      <>
        {editavel ? <Elo className="linha" para={`${r.modulo}/${l.id}`}>{dentro}<Icone nome="lapis" /></Elo>
          : abrir ? <button type="button" className="linha" onClick={abrir}>{dentro}<Icone nome={l.arquivo ? 'baixar' : 'abrir'} /></button>
          : site ? <a className="linha" href={site} target="_blank" rel="noopener">{dentro}<Icone nome="abrir" /></a>
            : <Elo className="linha" para={`${r.modulo}/${l.id}`}>{dentro}</Elo>}
        {editavel && abrir && <BotaoIcone icone={l.arquivo ? 'baixar' : 'abrir'} rotulo={`Abrir ${resumo.titulo}`} onClick={abrir} />}
        {editavel && site && <a className="bi" href={site} target="_blank" rel="noopener" aria-label={`Ver ${resumo.titulo} no site`} title="Ver no site"><Icone nome="abrir" /></a>}
      </>
    );
  };
  const linhas = (l: Linha[]) => <ul className="linhas">{l.map((x) => <li key={x.id}>{conteudo(x)}</li>)}</ul>;

  return (
    <>
      <Cabecalho titulo={modulo.nome} texto={r.texto}>
        {podeCriar && r.verNoSite && dados?.some((l) => l.publicado) && <a className="b b-linha" href={r.verNoSite.endereco} target="_blank" rel="noopener"><Icone nome="abrir" /><span>{r.verNoSite.rotulo}</span></a>}
        {podeCriar && <Botao estilo="forte" para={`${r.modulo}/novo`}>{r.novo}</Botao>}
      </Cabecalho>
      {erro ? <Falha erro={erro} tentar={recarregar} /> : !dados ? <Carregando /> : (
        <>
          {(r.filtros || dados.length > 8) && (
            <div className="ferramentas">
              {r.filtros && <Filtros rotulo="Mostrar" valor={procura ? '' : String(filtro)} aoMudar={(v) => { setProcura(''); setFiltro(Number(v)); }} opcoes={r.filtros.map((f, i) => ({ chave: String(i), nome: f.nome, total: total(i) }))} />}
              {dados.length > 8 && <Busca valor={procura} aoMudar={setProcura} rotulo="Procurar" />}
            </div>
          )}
          {!vistos.length ? <Vazio titulo={procura ? 'Nada com esse nome' : 'Nada por aqui'}><p>{procura ? 'Tente outra palavra.' : r.vazio}</p></Vazio>
            : arrasta ? <Ordenavel className="linhas" itens={vistos} aoMudar={(n) => { const fila = [...n]; const ids = new Set(n.map((x) => x.id)); setItens(itens.map((x) => (ids.has(x.id) ? fila.shift()! : x))); }} aoSoltar={soltar} nome={(l) => r.nomeDe(l)}>{conteudo}</Ordenavel>
              : r.parte ? partes.map(([titulo, l]) => <section key={titulo} className="dia"><h2>{titulo}</h2>{linhas(l)}</section>)
                : linhas(vistos)}
        </>
      )}
    </>
  );
}
