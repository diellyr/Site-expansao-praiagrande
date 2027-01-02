import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode, type SyntheticEvent } from 'react';
import { focoMidia, urlMidia } from '../../dominio/midia';
import { ajustarLinha, FOTOS_POR_LINHA, lerMovimento, RECOMENDADO, SEM_RITMO, VIDEOS_POR_LINHA, type Limites, type ModoDeFotos, type Mostra, type Movimento, type Rostos } from '../../dominio/movimento';
import { alterar, obter, usarDados, usarTabela, type Linha } from '../dados';
import { Miniatura, usarMidias } from '../midias';
import { ENTRADAS, FORCAS, FOTOS, nomeDe, QUEM, RITMOS, ROSTOS, TAMANHOS, TROCAS, VIDEOS, type Opcao } from '../movimento';
import { Elo, usarRota } from '../rota';
import { avisar, avisarErro, Botao, Cabecalho, Carregando, confirmar, Dialogo, Falha, Filtros, Icone } from '../ui';
import { BarraDeSalvar, Indice, irParaParte } from './Edicao';

const igual = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

// ---------------------------------------------------------------- cartões com exemplo

interface Foto { url: string; foco: string }

/** Fotos e capas do próprio site, para os exemplos mostrarem o resultado de verdade. */
function usarFotosDoSite(): { fotos: Foto[]; capas: Foto[]; rostos: Foto[] } {
  const { mapa } = usarMidias();
  const dosAlbuns = usarTabela('album_fotos');
  const videos = usarTabela('videos');
  const integrantes = usarTabela('integrantes');
  return useMemo(() => {
    const foto = (id: string | null): Foto[] => { const m = id ? mapa.get(id) : undefined; return m?.tipo === 'imagem' ? [{ url: urlMidia(m, 320), foco: focoMidia(m) }] : []; };
    return {
      fotos: (dosAlbuns ?? []).slice(0, 24).flatMap((f) => foto(f.midia_id)).slice(0, 12),
      capas: (videos ?? []).slice(0, 8).flatMap((v) => (v.capa_id ? foto(v.capa_id) : [{ url: `https://i.ytimg.com/vi/${v.youtube_id}/mqdefault.jpg`, foco: '50% 50%' }])),
      rostos: (integrantes ?? []).filter((i) => i.publicado).flatMap((i) => foto(i.foto_id)).slice(0, 10),
    };
  }, [mapa, dosAlbuns, videos, integrantes]);
}

const FILAS: Record<string, number[][]> = { mosaico: [[1.5, 0.7, 1.2], [0.7, 1.3, 1.5]], linhas: [[0.62, 0.19, 0.19], [0.19, 0.62, 0.19]] };
const QUANTAS: Record<string, number> = { editorial: 5, quadrados: 12, retratos: 8, carrossel: 4, faixa: 5, grade: 4 };

/** O exemplo de cada escolha. Parado, já mostra o que ela faz; com data-toca, faz o movimento uma vez (painel.css). */
function Cena({ grupo, chave, fotos, desde = 0 }: { grupo: string; chave: string; fotos: Foto[]; desde?: number }) {
  const quadro = (i: number, g?: number, n = i) => {
    const f = fotos[(desde + i) % (fotos.length || 1)];
    return <i key={n} style={{ '--foto': f && `url("${f.url}")`, '--foco': f?.foco, '--g': g, '--n': n } as CSSProperties} />;
  };
  /** As cinco primeiras e elas de novo: depois de passar cinco, a fileira está como no começo. */
  const fileira = (de: number) => <b key={de}>{Array.from({ length: 10 }, (_, i) => quadro(de + (i % 5), undefined, i))}</b>;
  const varios = (n: number) => Array.from({ length: n }, (_, i) => quadro(i));
  const galeria = grupo === 'fotos' || grupo === 'videos';
  return (
    <span data-grupo={galeria ? 'galeria' : grupo} data-cena={chave} data-video={grupo === 'videos' || undefined}>
      {grupo === 'entrada' ? varios(3) : grupo === 'troca' ? varios(2) : grupo === 'forca' ? <><b><s /><s /><s /></b>{quadro(0)}</>
        : grupo === 'rostos' ? (chave === 'lugar' ? [0, 1, 2, 3].map((i) => <b key={i}>{quadro(i)}{i % 2 === 1 && quadro(i + 4)}</b>) : <>{fileira(0)}{chave === 'duas' && fileira(5)}</>)
        : FILAS[chave] ? FILAS[chave].map((fila, k) => <b key={k}>{fila.map((g, i) => quadro(k * fila.length + i, g))}</b>)
          : chave === 'destaque' ? <><b>{varios(2)}</b><b>{varios(5)}</b></>
            : varios(QUANTAS[chave])}
      {(grupo === 'fotos' || grupo === 'rostos') && <u />}
    </span>
  );
}

function Cartao({ nome, opcao: [chave, titulo, explica], ordem, marcado, recomendado, escolher, children }: { nome: string; opcao: Opcao<string>; ordem: number; marcado: boolean; recomendado: boolean; escolher: () => void; children: ReactNode }) {
  const cartao = useRef<HTMLLabelElement>(null);
  const livre = useRef(0);
  const tocar = () => {
    const cena = cartao.current?.querySelector('.cena > span');
    if (!cena || performance.now() < livre.current || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    livre.current = performance.now() + 1500;
    // Na segunda vez a troca faz o caminho de volta
    cena.toggleAttribute('data-volta', cena.hasAttribute('data-toca') && !cena.hasAttribute('data-volta'));
    cena.removeAttribute('data-toca');
    void cena.clientWidth;
    cena.setAttribute('data-toca', '');
  };
  // Cada exemplo se apresenta uma vez, quando a rolagem chega nele. Depois, com o mouse em cima ou ao tocar.
  useEffect(() => {
    let espera: ReturnType<typeof setTimeout>;
    const olho = new IntersectionObserver(([e]) => { if (e.isIntersecting) { olho.disconnect(); espera = setTimeout(tocar, 250 + (ordem % 4) * 180); } }, { threshold: 0.6 });
    olho.observe(cartao.current!);
    return () => { olho.disconnect(); clearTimeout(espera); };
  }, []);
  return (
    <label ref={cartao} className="cartao" onPointerEnter={(e) => { if (e.pointerType === 'mouse') tocar(); }}>
      <input type="radio" name={nome} value={chave} checked={marcado} onChange={escolher} onClick={tocar} aria-describedby={`${nome}-${chave}`} />
      <span className="cartao-dentro">
        <span className="cena" aria-hidden="true">{children}</span>
        <span className="cartao-texto"><b>{titulo}</b>{marcado && <Icone nome="certo" />}<small id={`${nome}-${chave}`}>{explica}{recomendado && <> <em>Recomendado.</em></>}</small></span>
      </span>
    </label>
  );
}

function Cartoes<T extends string>({ grupo, rotulo, opcoes, valor, recomendado, fotos, escolher }: { grupo: string; rotulo: string; opcoes: Opcao<T>[]; valor: T; recomendado: T; fotos: Foto[]; escolher: (v: T) => void }) {
  const nome = useId();
  return (
    <div className="cartoes" role="radiogroup" aria-label={rotulo}>
      {opcoes.map((o, i) => <Cartao key={o[0]} nome={nome} opcao={o} ordem={i} marcado={o[0] === valor} recomendado={o[0] === recomendado} escolher={() => escolher(o[0])}><Cena grupo={grupo} chave={o[0]} fotos={fotos} desde={grupo === 'fotos' ? i : i * 2} /></Cartao>)}
    </div>
  );
}

const numeros = ([menor, maior]: readonly number[]) => Array.from({ length: maior - menor + 1 }, (_, i) => menor + i);

/** Escolha curta, em botões lado a lado. */
function Botoes<T extends string | number>({ rotulo, opcoes, valor, escolher, ajuda }: { rotulo: string; opcoes: readonly (readonly [valor: T, nome: string, ...resto: unknown[]])[]; valor: T; escolher: (v: T) => void; ajuda: string }) {
  const nome = useId();
  return (
    <div className="campo">
      <span className="rotulo" id={nome}>{rotulo}</span>
      <div className="opcoes" role="radiogroup" aria-labelledby={nome} aria-describedby={`${nome}-ajuda`}>{opcoes.map(([v, texto]) => <label key={v}><input type="radio" name={nome} checked={v === valor} onChange={() => escolher(v)} /><span><b>{texto}</b></span></label>)}</div>
      <p className="ajuda" id={`${nome}-ajuda`}>{ajuda}</p>
    </div>
  );
}

function PorLinha<M extends string>({ rotulo, mostra, limites, escolher }: { rotulo: string; mostra: Mostra<M>; limites: Limites<M>; escolher: (linha: number) => void }) {
  const l = limites[mostra.modo];
  return l ? <Botoes rotulo={rotulo} opcoes={numeros(l).map((n) => [n, String(n)] as const)} valor={mostra.linha} escolher={escolher} ajuda={`O recomendado é ${l[2]}. No celular o site ajusta sozinho ao tamanho da tela.`} /> : null;
}

// ---------------------------------------------------------------- prévia do site

const PAGINAS = [
  { chave: '/galeria', nome: 'Galeria', dica: 'Role a página para ver as fotos chegando e toque em uma para ver a troca.' },
  { chave: '/videos', nome: 'Vídeos', dica: 'Role a página para ver as capas chegando e toque em uma para abrir.' },
  { chave: '/', nome: 'Início', dica: 'Role a página para ver tudo chegando.' },
  { chave: '/#rostos', nome: 'Integrantes', dica: 'Arraste as fotos para o lado e toque no botão de pausar para ver como respondem.' },
];

/** Rola a prévia, e só ela, até a parte pedida. Com a parte no endereço, o navegador rolaria o painel junto. */
function rolarPrevia(janela: Window, ancora: string) {
  const alvo = ancora ? janela.document.getElementById(ancora) : null;
  const folga = alvo ? [parseFloat(janela.getComputedStyle(alvo).scrollMarginTop), parseFloat(janela.getComputedStyle(janela.document.documentElement).scrollPaddingTop)].reduce((a, b) => a + (b || 0), 0) : 0;
  janela.scrollTo({ top: alvo ? alvo.getBoundingClientRect().top + janela.scrollY - folga : 0, behavior: 'instant' });
}

/** O site com as escolhas da tela, antes de salvar. A página nova carrega atrás da que está à vista e assume o lugar na mesma altura. */
function Quadro({ caminho, consulta }: { caminho: string; consulta: string }) {
  const [pagina, ancora = ''] = caminho.split('#');
  const endereco = `${pagina}?${consulta}`;
  const [telas, setTelas] = useState([endereco]);
  const area = useRef<HTMLDivElement>(null);
  // Outra parte da página que já está aberta
  useEffect(() => { const j = area.current!.querySelector('iframe')!.contentWindow; if (j?.document.readyState === 'complete') rolarPrevia(j, ancora); }, [caminho]);
  useEffect(() => {
    const espera = setTimeout(() => setTelas(([atual]) => (atual === endereco ? [atual] : [atual, endereco])), 250);
    return () => clearTimeout(espera);
  }, [endereco]);
  const pronta = (e: SyntheticEvent<HTMLIFrameElement>) => {
    const nova = e.currentTarget;
    const velha = area.current!.querySelector('iframe')!;
    // Os links da prévia levam as escolhas junto, para a pessoa passear pelo site com elas
    nova.contentDocument?.addEventListener('click', (c) => {
      const a = (c.target as Element).closest<HTMLAnchorElement>('a[href]');
      if (a && a.origin === location.origin && !a.target && !a.hash) a.search = consulta;
    }, true);
    if (ancora) rolarPrevia(nova.contentWindow!, ancora);
    if (velha === nova) return;
    if (!ancora && velha.contentWindow?.location.pathname === nova.contentWindow?.location.pathname) nova.contentWindow?.scrollTo({ top: velha.contentWindow!.scrollY, behavior: 'instant' });
    setTelas([telas[telas.length - 1]]);
  };
  return <div className="previa-quadro" ref={area}>{telas.map((t) => <iframe key={t} src={t} onLoad={pronta} title="Prévia do site com as suas escolhas" />)}</div>;
}

function Previa({ caminho, aoMudar, consulta, celular }: { caminho: string; aoMudar: (c: string) => void; consulta: string; celular?: boolean }) {
  const pagina = PAGINAS.find((p) => p.chave === caminho) ?? PAGINAS.find((p) => p.chave === caminho.split('#')[0])!;
  return (
    <>
      <Filtros rotulo="Página da prévia" valor={pagina.chave} aoMudar={aoMudar} opcoes={PAGINAS} />
      <div className="previa-tela" data-celular={celular || undefined}><Quadro caminho={caminho} consulta={consulta} /></div>
      <p className="miudo">{pagina.dica}</p>
    </>
  );
}

// ---------------------------------------------------------------- tela

/** Com espaço, a prévia fica ao lado das escolhas. Sem espaço, ela abre por cima, pelo botão da barra. */
const COM_ESPACO = '(min-width: 1240px)';
const acompanhar = (f: () => void) => { const m = matchMedia(COM_ESPACO); m.addEventListener('change', f); return () => m.removeEventListener('change', f); };
const usarEspaco = () => useSyncExternalStore(acompanhar, () => matchMedia(COM_ESPACO).matches);

export function Transicoes() {
  const { dados, erro, recarregar } = usarDados('configuracoes', () => obter('configuracoes', '1'));
  if (erro) return <><Cabecalho titulo="Fotos e transições" /><Falha erro={erro} tentar={recarregar} /></>;
  return dados ? <Escolhas linha={dados} /> : <><Cabecalho titulo="Fotos e transições" /><Carregando /></>;
}

/** As partes da tela. Outras telas chegam direto em uma delas com ?parte=<chave>. */
const PARTES = { fotos: 'Fotos', videos: 'Vídeos', rostos: 'Integrantes e departamentos', entrada: 'Como aparecem', troca: 'Como se trocam', forca: 'Movimento do site', albuns: 'Álbuns' };
type Chave = keyof typeof PARTES;
const idDaParte = (chave: string) => `parte-${chave}`;

function Parte({ chave, texto, children }: { chave: Chave; texto: string; children: ReactNode }) {
  return <section id={idDaParte(chave)} tabIndex={-1} className="grupo"><header><h2>{PARTES[chave]}</h2><p>{texto}</p></header><div className="escolhas">{children}</div></section>;
}

function Escolhas({ linha }: { linha: Linha }) {
  const salvo = useMemo(() => lerMovimento(linha.dados.movimento), [linha]);
  const [rascunho, setRascunho] = useState<Movimento | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const pedida = usarRota().busca.get('parte');
  const [caminho, setCaminho] = useState(pedida === 'rostos' ? '/#rostos' : '/galeria');
  const [celular, setCelular] = useState(true);
  const [aberta, setAberta] = useState(false);
  const espaco = usarEspaco();
  const albuns = usarTabela('albuns');
  const { fotos, capas, rostos } = usarFotosDoSite();
  const v = rascunho ?? salvo;
  const mudou = !igual(v, salvo);
  useEffect(() => { setRascunho((r) => (r && igual(r, salvo) ? null : r)); }, [salvo]);
  useEffect(() => { if (pedida) irParaParte(idDaParte(pedida), 'instant'); }, [pedida]);

  /** Muda uma escolha e leva a prévia para a página em que ela aparece. */
  const mudar = (m: Partial<Movimento>, onde?: string) => { setRascunho({ ...v, ...m }); if (onde) setCaminho(onde); };
  const nosRostos = (r: Partial<Rostos>) => mudar({ rostos: { ...v.rostos, ...r } }, '/#rostos');
  const noAlbum = (a: Linha, jeito: Mostra<ModoDeFotos> | null) => {
    const { [a.id]: _, ...outros } = v.albuns;
    mudar({ albuns: jeito ? { ...outros, [a.id]: jeito } : outros }, a.publicado ? `/galeria#${a.slug}` : undefined);
  };

  const salvar = async () => {
    setOcupado(true);
    try {
      // As outras configurações do site moram na mesma linha: grava só a parte desta tela, por cima do que está valendo agora
      const atual = await obter('configuracoes', '1');
      if (!atual) return;
      if (!igual(lerMovimento(atual.dados.movimento), salvo) && !(await confirmar({ titulo: 'Outra pessoa mudou esta tela', texto: 'Enquanto você escolhia, alguém salvou outras opções aqui. Você pode gravar as suas por cima.', sim: 'Gravar as minhas' }))) return;
      const existem = albuns && new Set(albuns.map((a) => a.id));
      const movimento = { ...v, albuns: Object.fromEntries(Object.entries(v.albuns).filter(([id]) => !existem || existem.has(id))) };
      await alterar('configuracoes', atual.id, { dados: { ...atual.dados, movimento } }, atual.atualizado_em);
      setRascunho(movimento);
      avisar('Salvo. O site já está assim.');
    } catch (e) { avisarErro(e); } finally { setOcupado(false); }
  };

  const consulta = `previa=1&movimento=${encodeURIComponent(JSON.stringify(v))}`;
  const parado = v.forca === 'parado' && <p className="ajuda">O movimento do site está em Parado, então esta escolha não aparece. Você muda isso no fim da tela.</p>;
  return (
    <div className="transicoes" data-previa={espaco || undefined}>
      <div className="transicoes-escolhas">
        <Cabecalho titulo="Fotos e transições" texto="Como o site mostra as fotos e os vídeos, e o movimento deles. Cada escolha vale para o computador e para o celular.">
          {!igual(v, RECOMENDADO) && <Botao icone="desfazer" onClick={() => setRascunho(RECOMENDADO)}>Voltar ao recomendado</Botao>}
        </Cabecalho>
        <Indice partes={Object.entries(PARTES).filter(([k]) => k !== 'albuns' || !albuns || albuns.length > 0).map(([k, nome]) => [idDaParte(k), nome])} />

        <Parte chave="fotos" texto="O jeito de mostrar as fotos na galeria e nas páginas.">
          <Cartoes grupo="fotos" rotulo="Jeito de mostrar as fotos" opcoes={FOTOS} valor={v.fotos.modo} recomendado={RECOMENDADO.fotos.modo} fotos={fotos} escolher={(modo) => mudar({ fotos: { modo, linha: ajustarLinha(modo, undefined, FOTOS_POR_LINHA) } }, '/galeria')} />
          <PorLinha rotulo="Fotos por linha no computador" mostra={v.fotos} limites={FOTOS_POR_LINHA} escolher={(n) => mudar({ fotos: { ...v.fotos, linha: n } }, '/galeria')} />
        </Parte>

        <Parte chave="videos" texto="O jeito de mostrar as mensagens em vídeo, no início e na página de vídeos.">
          <Cartoes grupo="videos" rotulo="Jeito de mostrar os vídeos" opcoes={VIDEOS} valor={v.videos.modo} recomendado={RECOMENDADO.videos.modo} fotos={capas} escolher={(modo) => mudar({ videos: { modo, linha: ajustarLinha(modo, undefined, VIDEOS_POR_LINHA) } }, '/videos')} />
          <PorLinha rotulo="Vídeos por linha no computador" mostra={v.videos} limites={VIDEOS_POR_LINHA} escolher={(n) => mudar({ videos: { ...v.videos, linha: n } }, '/videos')} />
        </Parte>

        <Parte chave="rostos" texto="A fileira de fotos da página inicial: como ela passa, de que tamanho e quem aparece.">
          <Cartoes grupo="rostos" rotulo="Como as fotos dos integrantes passam" opcoes={ROSTOS} valor={v.rostos.modo} recomendado={RECOMENDADO.rostos.modo} fotos={rostos} escolher={(modo) => nosRostos({ modo })} />
          {parado}
          {v.rostos.modo === 'lugar' && <Botoes rotulo="Como uma dá lugar à outra" opcoes={TROCAS} valor={v.rostos.troca} escolher={(troca) => nosRostos({ troca })} ajuda={`O recomendado é ${nomeDe(TROCAS, RECOMENDADO.rostos.troca)}.`} />}
          {!SEM_RITMO.includes(v.rostos.modo) && <Botoes rotulo="Velocidade" opcoes={RITMOS} valor={v.rostos.ritmo} escolher={(ritmo) => nosRostos({ ritmo })} ajuda={`O recomendado é ${nomeDe(RITMOS, RECOMENDADO.rostos.ritmo)}. Com o mouse em cima ou o dedo nas fotos, elas esperam. Quem visita também pode pausar.`} />}
          <Botoes rotulo="Tamanho das fotos" opcoes={TAMANHOS} valor={v.rostos.tamanho} escolher={(tamanho) => nosRostos({ tamanho })} ajuda={`O recomendado é ${nomeDe(TAMANHOS, RECOMENDADO.rostos.tamanho)}.`} />
          <Botoes rotulo="Quem aparece" opcoes={QUEM} valor={v.rostos.quem} escolher={(quem) => nosRostos({ quem })} ajuda={`O recomendado é ${nomeDe(QUEM, RECOMENDADO.rostos.quem)}. Só entra quem tem foto.`} />
          <p className="ajuda">Para trocar uma foto, abra <Elo className="atalho" para="integrantes">Integrantes</Elo>. A de quem só está na equipe de um departamento fica em <Elo className="atalho" para="departamentos">Departamentos</Elo>. O título e o texto desta parte ficam em <Elo className="atalho" para="paginas">Páginas</Elo>, na Página inicial.</p>
        </Parte>

        <Parte chave="entrada" texto="O que acontece quando a rolagem chega em uma foto ou em um vídeo.">
          <Cartoes grupo="entrada" rotulo="Como as fotos e os vídeos aparecem" opcoes={ENTRADAS} valor={v.entrada} recomendado={RECOMENDADO.entrada} fotos={fotos} escolher={(entrada) => mudar({ entrada })} />
          {parado}
        </Parte>

        <Parte chave="troca" texto="A passagem de uma para a outra na foto ampliada, no carrossel e no destaque com miniaturas.">
          <Cartoes grupo="troca" rotulo="Como uma foto dá lugar à outra" opcoes={TROCAS} valor={v.troca} recomendado={RECOMENDADO.troca} fotos={fotos} escolher={(troca) => mudar({ troca })} />
          {parado}
          <label className="chave"><input type="checkbox" checked={v.sozinho} onChange={(e) => mudar({ sozinho: e.target.checked })} /><span>Passar para a próxima sozinho</span></label>
          <p className="ajuda">Só no carrossel e no destaque com miniaturas, a cada 6 segundos. Quem visita pode pausar.</p>
        </Parte>

        <Parte chave="forca" texto="Quanto as páginas se mexem durante a rolagem.">
          <Cartoes grupo="forca" rotulo="Movimento do site" opcoes={FORCAS} valor={v.forca} recomendado={RECOMENDADO.forca} fotos={fotos} escolher={(forca) => mudar({ forca })} />
          <p className="ajuda">Quem liga a opção de reduzir movimento no próprio aparelho vê o site parado em qualquer uma das três.</p>
        </Parte>

        {albuns && albuns.length > 0 && (
          <Parte chave="albuns" texto="Um álbum pode ter um jeito só dele. Os outros seguem o que está escolhido em Fotos.">
            <ul className="linhas">
              {albuns.map((a) => {
                const jeito = v.albuns[a.id];
                const l = jeito && FOTOS_POR_LINHA[jeito.modo];
                return (
                  <li key={a.id}>
                    <div className="linha album-jeito">
                      <Miniatura id={a.capa_id} letra={a.titulo} /><span className="linha-texto"><b>{a.titulo}</b></span>
                      <select aria-label={`Jeito do álbum ${a.titulo}`} value={jeito?.modo ?? ''} onChange={(e) => { const modo = e.target.value as ModoDeFotos | ''; noAlbum(a, modo ? { modo, linha: ajustarLinha(modo, undefined, FOTOS_POR_LINHA) } : null); }}>
                        <option value="">Igual aos outros</option>{FOTOS.map(([k, n]) => <option key={k} value={k}>{n}</option>)}
                      </select>
                      {l && <select aria-label={`Fotos por linha no álbum ${a.titulo}`} value={jeito.linha} onChange={(e) => noAlbum(a, { ...jeito, linha: Number(e.target.value) })}>{numeros(l).map((n) => <option key={n} value={n}>{n} por linha</option>)}</select>}
                    </div>
                  </li>
                );
              })}
            </ul>
          </Parte>
        )}

        <BarraDeSalvar mudou={mudou} ocupado={ocupado} salvar={salvar} descartar={() => setRascunho(null)}>{!espaco && <Botao icone="foto" onClick={() => setAberta(true)}>Ver como fica</Botao>}</BarraDeSalvar>
      </div>

      {espaco && (
        <aside className="previa" aria-label="Prévia do site">
          <div className="previa-topo"><span>Como vai ficar</span><Botao estilo="texto" onClick={() => setCelular(!celular)}>{celular ? 'Ver no computador' : 'Ver no celular'}</Botao></div>
          <Previa caminho={caminho} aoMudar={setCaminho} consulta={consulta} celular={celular} />
        </aside>
      )}
      {aberta && !espaco && <Dialogo titulo="Como vai ficar" largo aoFechar={() => setAberta(false)}><div className="previa-cheia"><Previa caminho={caminho} aoMudar={setCaminho} consulta={consulta} celular /></div></Dialogo>}
    </div>
  );
}
