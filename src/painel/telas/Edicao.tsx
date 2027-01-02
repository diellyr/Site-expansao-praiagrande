import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { usarAcesso } from '../acesso';
import { moduloDe } from '../catalogo';
import { alterar, criar, desfazer, ErroDeDados, excluir, listar, obter, type Linha } from '../dados';
import { Campos } from '../formulario/Campos';
import { gravarCampo, validar, type Grupo, type Valores } from '../formulario/tipos';
import type { Recurso } from '../recursos/tipos';
import { Elo, guardarSaida, irPara } from '../rota';
import { avisar, avisarErro, Botao, Cabecalho, Carregando, confirmar, Falha, Icone, Vazio } from '../ui';

const FIXOS = new Set(['id', 'criado_em', 'atualizado_em']);
const igual = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** Só as colunas que mudaram: duas pessoas podem mexer em partes diferentes sem se atrapalhar. */
function diferencas(antes: Valores, depois: Valores): Valores {
  return Object.fromEntries(Object.entries(depois).filter(([k, v]) => !FIXOS.has(k) && !igual(v, antes[k])));
}

/** Traz de volta o último item excluído com este id. */
export async function desfazerExclusao(tabela: string, id: string) {
  const [registro] = await listar<{ id: number }>('auditoria', { campos: 'id', filtro: (q) => q.eq('tabela', tabela).eq('registro_id', id).eq('acao', 'excluiu'), ordem: [['id', false]], limite: 1 });
  if (!registro) throw new ErroDeDados('Não achei o registro desta exclusão no histórico.');
  await desfazer(registro.id);
}

async function copiarFilhos(f: NonNullable<Recurso['filhos']>, de: string, para: string) {
  const itens = await listar(f.tabela, { filtro: (q) => q.eq(f.ligacao, de) });
  if (itens.length) await criar(f.tabela, itens.map(({ id: _, criado_em: _c, atualizado_em: _a, ...i }) => ({ ...i, ...f.limpar, [f.ligacao]: para })));
}

const enderecoOcupado = (e: unknown) => e instanceof ErroDeDados && e.codigo === '23505' && /endereço/.test(e.message);

/** Rola até uma parte da tela e põe o foco nela. */
export function irParaParte(id: string, jeito: ScrollBehavior = 'smooth') {
  const s = document.getElementById(id);
  s?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : jeito });
  s?.focus({ preventScroll: true });
}

/** No alto das telas compridas: o nome de cada parte, para ir direto a ela. */
export function Indice({ partes }: { partes: (readonly [id: string, nome: string])[] }) {
  return <nav className="indice" aria-label="Partes desta tela"><ul>{partes.map(([id, nome]) => <li key={id}><button type="button" onClick={() => irParaParte(id)}>{nome}</button></li>)}</ul></nav>;
}

/** Seções do formulário, com o título de um lado e os campos do outro. Formulário comprido ganha um índice no alto. */
export function Grupos({ grupos, ...resto }: { grupos: Grupo[] } & Omit<React.ComponentProps<typeof Campos>, 'campos'>) {
  const base = useId();
  const acesso = usarAcesso();
  const vistos = grupos.filter((g) => !g.quando || g.quando(resto.valores));
  const atalho = ({ atalho: a }: Grupo) => a && acesso.nivel(a.para.split('?')[0]) > 0 && <Elo className="atalho" para={a.para}>{a.nome}</Elo>;
  return (
    <>
      {vistos.length > 7 && <Indice partes={vistos.map((g, i) => [`${base}${i}`, g.titulo])} />}
      {vistos.map((g, i) => <section key={g.titulo} id={`${base}${i}`} tabIndex={-1} className="grupo"><header><h2>{g.titulo}</h2>{g.ajuda && <p>{g.ajuda}</p>}{atalho(g)}</header><Campos campos={g.campos} {...resto} /></section>)}
    </>
  );
}

/** Barra fixa de salvar, com Ctrl+S e aviso de mudanças pendentes. */
export function BarraDeSalvar({ mudou, ocupado, salvar, descartar, novo, proximo = '', children }: { mudou: boolean; ocupado: boolean; salvar: () => void; descartar?: () => void; novo?: boolean; proximo?: string; children?: React.ReactNode }) {
  const ref = useRef(salvar);
  ref.current = salvar;
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); ref.current(); } };
    addEventListener('keydown', tecla);
    return () => removeEventListener('keydown', tecla);
  }, []);
  useEffect(() => {
    guardarSaida(mudou ? () => confirmar({ titulo: 'Sair sem salvar?', texto: 'As mudanças desta tela ainda não foram salvas.', sim: 'Sair sem salvar', nao: 'Continuar editando', perigo: true }) : null);
    return () => guardarSaida(null);
  }, [mudou]);
  return (
    <div className="barra" data-mudou={mudou || undefined}>
      <Botao estilo="forte" ocupado={ocupado} disabled={!mudou && !novo} onClick={salvar}>{ocupado ? 'Salvando…' : 'Salvar'}</Botao>
      {mudou && descartar && <Botao estilo="texto" onClick={descartar} disabled={ocupado}>Descartar mudanças</Botao>}
      <span className="barra-aviso" role="status">{novo ? proximo : mudou ? 'Há mudanças para salvar' : 'Tudo salvo'}</span>
      {children}
    </div>
  );
}

/** Leva a pessoa até o primeiro campo com erro, mesmo que ele esteja dentro de uma seção que acabou de abrir. */
function primeiroErro() {
  setTimeout(() => {
    const campo = document.querySelector<HTMLElement>('.campo[data-erro]:not(:has(.campo[data-erro]))');
    campo?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    campo?.querySelector<HTMLElement>('input, textarea, select, button')?.focus({ preventScroll: true });
  }, 60);
}

export function Edicao({ recurso: r, id, busca }: { recurso: Recurso; id: string; busca: URLSearchParams }) {
  const acesso = usarAcesso();
  const novo = id === 'novo';
  const [original, setOriginal] = useState<Linha | null>(null);
  const [base, setBase] = useState<Valores | null>(null);
  const [valores, setValores] = useState<Valores | null>(null);
  const [erro, setErro] = useState<ErroDeDados | null>(null);
  const [sumiu, setSumiu] = useState(false);
  const [erros, setErros] = useState<Record<string, string>>({});
  const [ocupado, setOcupado] = useState(false);
  const [previa, setPrevia] = useState(() => localStorage.getItem('expansao-previa') === '1');
  const [versao, setVersao] = useState(0);
  const copia = busca.get('copia');
  const abrirLinha = (l: Linha) => { const pronta = r.aoAbrir?.(l) ?? l; setOriginal(l); setBase(pronta); setValores(pronta); };

  const abrir = useCallback(async () => {
    setErro(null);
    try {
      if (novo) {
        const modelo = copia && r.duplicar ? await obter(r.tabela, copia) : null;
        const inicio = { ...r.padrao(acesso), ...(modelo ? r.duplicar!(modelo) : {}) };
        // Outras telas podem abrir o formulário com campos já preenchidos.
        for (const [k, v] of busca) if (k !== 'copia') Object.assign(inicio, { [k]: v });
        setBase(inicio);
        setValores(inicio);
        return;
      }
      const l = await obter(r.tabela, id);
      if (!l) { setSumiu(true); return; }
      abrirLinha(l);
    } catch (e) { setErro(e as ErroDeDados); }
    // Só abre de novo quando troca o item.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [r, id, copia]);
  useEffect(() => { abrir(); }, [abrir]);

  const modulo = moduloDe(r.modulo)!;
  const voltar = { para: r.modulo, rotulo: modulo.nome };
  const podeEditar = novo ? acesso.nivel(r.modulo) === 2 : acesso.nivel(r.modulo) === 2 || Boolean(original && r.podeEditar?.(original, acesso));
  const grupos = useMemo(() => (valores ? (typeof r.grupos === 'function' ? r.grupos(valores, acesso) : r.grupos) : []), [r, valores, acesso]);
  const mudou = Boolean(base && valores && !igual(base, valores));

  if (erro) return <><Cabecalho titulo={modulo.nome} voltar={voltar} /><Falha erro={erro} tentar={abrir} /></>;
  if (sumiu) return <><Cabecalho titulo={modulo.nome} voltar={voltar} /><Vazio titulo="Este item não existe mais"><p>Ele pode ter sido excluído, ou o seu acesso não permite abrir.</p></Vazio></>;
  if (!valores || !base) return <Carregando linhas={6} />;

  const gravar = async (forcar = false): Promise<void> => {
    if (ocupado || !podeEditar) return;
    const campos = grupos.filter((g) => !g.quando || g.quando(valores)).flatMap((g) => g.campos);
    const achados = validar(campos, valores);
    setErros(achados);
    if (Object.keys(achados).length) { avisar('Confira os campos marcados.', { erro: true }); primeiroErro(); return; }
    setOcupado(true);
    try {
      const pronto = r.antesDeSalvar ? r.antesDeSalvar(valores) : valores;
      if (novo) {
        let criada: Linha | undefined;
        for (let n = 1; !criada; n += 1) {
          try { [criada] = await criar(r.tabela, n > 1 && pronto.slug ? gravarCampo(pronto, 'slug', `${pronto.slug}-${n}`) : pronto); } catch (e) { if (!enderecoOcupado(e) || n > 8) throw e; }
        }
        if (copia && r.filhos) await copiarFilhos(r.filhos, copia, criada.id);
        await r.depoisDeSalvar?.(criada, null);
        setBase(valores);
        guardarSaida(null);
        avisar(r.salvo);
        irPara(`${r.modulo}/${criada.id}`, { trocar: true });
        return;
      }
      const l = await alterar(r.tabela, id, diferencas(base, pronto), forcar ? undefined : original!.atualizado_em);
      await r.depoisDeSalvar?.(l, original);
      abrirLinha(l);
      setVersao((v) => v + 1);
      avisar(r.salvo);
    } catch (e) {
      if (e instanceof ErroDeDados && e.codigo === 'conflito') {
        setOcupado(false);
        if (await confirmar({ titulo: 'Outra pessoa mudou este item', texto: 'Enquanto você editava, alguém salvou outra versão. Você pode gravar os campos que mudou por cima ou abrir a versão nova e refazer a sua parte.', sim: 'Gravar por cima', nao: 'Abrir a versão nova' })) return gravar(true);
        return abrir();
      }
      avisarErro(e);
    } finally { setOcupado(false); }
  };

  const apagar = async () => {
    const aviso = await r.antesDeExcluir?.(original!);
    if (!(await confirmar({ titulo: `Excluir ${r.um}?`, texto: `“${r.nomeDe(original!)}” sai do site e do painel. ${aviso ?? ''}`.trim(), sim: 'Excluir', perigo: true }))) return;
    setOcupado(true);
    try {
      await r.aoExcluir?.(original!);
      await excluir(r.tabela, id);
      guardarSaida(null);
      avisar('Excluído.', acesso.admin && !r.semVolta ? { acao: { rotulo: 'Desfazer', fazer: () => desfazerExclusao(r.tabela, id).then(() => avisar('De volta ao lugar.'), avisarErro) } } : {});
      irPara(r.modulo);
    } catch (e) { avisarErro(e); setOcupado(false); }
  };

  const site = original ? r.site?.(original) : null;
  const mostrarPrevia = Boolean(site) && previa;
  const podeExcluir = !novo && acesso.nivel(r.modulo) === 2 && (r.podeExcluir?.(original!, acesso) ?? true);
  return (
    <div className="edicao" data-previa={mostrarPrevia || undefined}>
      <div className="edicao-form">
        <Cabecalho titulo={novo ? r.novo : r.nomeDe(valores) || r.um} voltar={voltar}>
          {site && <Botao className="so-largo" icone="foto" aria-pressed={previa} onClick={() => { localStorage.setItem('expansao-previa', previa ? '0' : '1'); setPrevia(!previa); }}>{previa ? 'Fechar a prévia' : 'Prévia ao lado'}</Botao>}
          {site && <a className="b b-linha" href={site} target="_blank" rel="noopener"><Icone nome="abrir" /><span>Ver no site</span></a>}
          {!novo && r.duplicar && acesso.nivel(r.modulo) === 2 && (r.podeDuplicar?.(original!) ?? true) && <Botao icone="copiar" para={`${r.modulo}/novo?copia=${id}`}>Duplicar</Botao>}
        </Cabecalho>
        <form onSubmit={(e) => { e.preventDefault(); gravar(); }} noValidate>
          <Grupos grupos={grupos} valores={valores} erros={erros} travado={!podeEditar} novo={novo} aoMudar={(v) => { setValores(r.derivar ? r.derivar(v, valores) : v); if (Object.keys(erros).length) setErros({}); }} />
          {podeEditar && (
            <BarraDeSalvar mudou={mudou} novo={novo} proximo={typeof r.proximo === 'function' ? r.proximo(valores) : r.proximo} ocupado={ocupado} salvar={() => gravar()} descartar={() => { setValores(base); setErros({}); }}>
              {podeExcluir && <Botao estilo="perigo" icone="lixo" disabled={ocupado} onClick={apagar}>Excluir</Botao>}
            </BarraDeSalvar>
          )}
        </form>
        {!novo && r.Extras && <r.Extras linha={original!} podeEditar={podeEditar} />}
      </div>
      {mostrarPrevia && <Previa endereco={site!} versao={versao} />}
    </div>
  );
}

function Previa({ endereco, versao }: { endereco: string; versao: number }) {
  const [celular, setCelular] = useState(true);
  return (
    <aside className="previa" aria-label="Prévia da página">
      <div className="previa-topo"><span>Como está no site</span><Botao estilo="texto" onClick={() => setCelular(!celular)}>{celular ? 'Ver no computador' : 'Ver no celular'}</Botao></div>
      <div className="previa-tela" data-celular={celular || undefined}><iframe key={versao} src={`${endereco}${endereco.includes('?') ? '&' : '?'}previa=1`} title="Prévia da página" /></div>
    </aside>
  );
}
