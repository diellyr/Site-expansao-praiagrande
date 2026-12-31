import { useEffect, useId, useMemo, useRef, useState, type ComponentType, type ReactNode } from 'react';
import type { Bloco, TipoBloco } from '../../dominio/tipos';
import { formatarTexto, criarSlug, textoPuro } from '../../dominio/texto';
import { idYoutube } from '../../dominio/youtube';
import { faltaNaVista, vistaDaRua } from '../../dominio/vista';
import { urlMidia } from '../../dominio/midia';
import { BLOCOS, ORDEM_DOS_BLOCOS } from '../blocos';
import { alterar, listar, usarDados, usarTabela } from '../dados';
import { EscolherMidia, Foco, usarEnvio } from '../Biblioteca';
import { ACEITA_IMAGEM, Miniatura, tamanho, usarMidias } from '../midias';
import { rotular } from '../nomes';
import { enviarMaterial } from '../recursos/materiais';
import { avisarErro, Botao, BotaoIcone, confirmar, Dialogo, Icone, Ordenavel } from '../ui';
import { usarAcesso } from '../acesso';
import { deCampoLocal, faltaNoBloco, gravarCampo, lerCampo, paraCampoLocal, validar, type Campo, type Valores } from './tipos';

type CampoDe<T extends Campo['tipo']> = Extract<Campo, { tipo: T }>;
interface Props<T extends Campo['tipo']> {
  campo: CampoDe<T>;
  id: string;
  valor: any;
  mudar: (v: unknown) => void;
  travado: boolean;
  invalido: boolean;
  valores: Valores;
  gravar: (mudancas: Valores) => void;
  novo: boolean;
}

// ---------------------------------------------------------------- texto

/** Área que cresce junto com o texto. */
function Area({ valor, linhas = 3, aoMudar, ...resto }: { valor: string; linhas?: number; aoMudar: (v: string) => void } & Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, 'onChange' | 'value'> & { ref?: React.Ref<HTMLTextAreaElement> }) {
  return <textarea {...resto} rows={linhas} value={valor} onChange={(e) => aoMudar(e.target.value)} />;
}

const FERRAMENTAS: { nome: string; rotulo: ReactNode; aplicar: (t: string) => string; linha?: boolean }[] = [
  { nome: 'Negrito', rotulo: <b>N</b>, aplicar: (t) => `*${t || 'negrito'}*` },
  { nome: 'Itálico', rotulo: <i>I</i>, aplicar: (t) => `_${t || 'itálico'}_` },
  { nome: 'Título', rotulo: 'Título', linha: true, aplicar: (t) => (t || 'Título').split('\n').map((l) => `# ${l.replace(/^#+\s*/, '')}`).join('\n') },
  { nome: 'Lista', rotulo: 'Lista', linha: true, aplicar: (t) => (t || 'Item').split('\n').map((l) => `- ${l.replace(/^[-•]\s*/, '')}`).join('\n') },
  { nome: 'Lista numerada', rotulo: 'Numerada', linha: true, aplicar: (t) => (t || 'Item').split('\n').map((l, i) => `${i + 1}. ${l.replace(/^\d+[.)]\s*/, '')}`).join('\n') },
];

function CampoRico({ campo, id, valor, mudar, travado, invalido }: Props<'rico'>) {
  const area = useRef<HTMLTextAreaElement>(null);
  const [ver, setVer] = useState(false);
  const texto = valor ?? '';
  const usar = (f: (typeof FERRAMENTAS)[number]) => {
    const a = area.current!;
    let [i, j] = [a.selectionStart, a.selectionEnd];
    if (f.linha) {
      i = texto.lastIndexOf('\n', i - 1) + 1;
      const fim = texto.indexOf('\n', j);
      j = fim < 0 ? texto.length : fim;
    }
    const trecho = f.aplicar(texto.slice(i, j));
    mudar(texto.slice(0, i) + trecho + texto.slice(j));
    requestAnimationFrame(() => { a.focus(); a.setSelectionRange(i + trecho.length, i + trecho.length); });
  };
  return (
    <div className="rico">
      {!travado && (
        <div className="rico-barra" role="toolbar" aria-label="Formatação">
          {FERRAMENTAS.map((f) => <button key={f.nome} type="button" title={f.nome} aria-label={f.nome} disabled={ver} onClick={() => usar(f)}>{f.rotulo}</button>)}
          <button type="button" className="rico-ver" aria-pressed={ver} onClick={() => setVer(!ver)}>{ver ? 'Voltar a escrever' : 'Ver como fica'}</button>
        </div>
      )}
      {ver || travado ? <div className="rico-previa texto" dangerouslySetInnerHTML={{ __html: formatarTexto(texto, 'h3') || '<p>Sem texto.</p>' }} />
        : <Area ref={area} id={id} valor={texto} linhas={campo.linhas ?? 6} aoMudar={mudar} aria-invalid={invalido || undefined} />}
    </div>
  );
}

// ---------------------------------------------------------------- endereços e links

function CampoEndereco({ campo, id, valor, mudar, travado, invalido, valores, novo }: Props<'endereco'>) {
  const [manual, setManual] = useState(!novo || Boolean(valor));
  const sugestao = criarSlug(campo.de(valores));
  useEffect(() => { if (!manual && sugestao !== (valor ?? '')) mudar(sugestao); }, [manual, sugestao]);
  return (
    <>
      <div className="prefixado"><span>{campo.prefixo}</span><input id={id} value={valor ?? ''} disabled={travado} maxLength={80} spellCheck={false} autoCapitalize="none" aria-invalid={invalido || undefined} onChange={(e) => { setManual(true); mudar(e.target.value.toLowerCase().replace(/\s+/g, '-')); }} onBlur={(e) => { if (!e.target.value) setManual(false); else mudar(criarSlug(e.target.value)); }} /></div>
      {!novo && !travado && <p className="ajuda">Mudar o endereço quebra os links que já foram compartilhados.</p>}
    </>
  );
}

/** Todas as páginas do site, para escolher em vez de decorar endereços. */
function usarPaginasDoSite() {
  return usarDados('paginas:links', async () => {
    const partes = await Promise.all([
      listar('paginas', { campos: 'id,titulo,slug', ordem: [['titulo', true]] }),
      listar('departamentos', { campos: 'id,nome,slug', ordem: [['ordem', true]] }),
      listar('congregacoes', { campos: 'id,nome,slug', ordem: [['nome', true]] }),
      listar('estudos', { campos: 'id,titulo,slug', ordem: [['ordem', true]] }),
    ]);
    const [paginas, departamentos, congregacoes, estudos] = partes;
    return [
      ...paginas.map((p) => [p.slug === 'inicio' ? '/' : `/${p.slug}`, p.titulo]),
      ['/eventos/calendario', 'Calendário de eventos'], ['/eventos/realizados', 'Eventos realizados'], ['/aniversariantes', 'Aniversariantes do mês'], ['/entrar', 'Área interna'],
      ...departamentos.map((d) => [`/departamentos/${d.slug}`, `Departamento ${d.nome}`]),
      ...congregacoes.map((c) => [`/congregacoes/${c.slug}`, `Congregação ${c.nome}`]),
      ...estudos.map((e) => [`/aprendizado/${e.slug}`, e.titulo]),
    ] as [string, string][];
  }).dados;
}

function CampoLink({ campo, id, valor, mudar, travado, invalido }: Props<'link'>) {
  const paginas = usarPaginasDoSite();
  const nome = paginas?.find(([u]) => u === valor)?.[1];
  return (
    <>
      <input id={id} list={`${id}-paginas`} value={valor ?? ''} disabled={travado} placeholder={campo.exemplo ?? '/eventos ou https://…'} autoCapitalize="none" spellCheck={false} aria-invalid={invalido || undefined} onChange={(e) => mudar(e.target.value.trim())} />
      <datalist id={`${id}-paginas`}>{paginas?.map(([u, n]) => <option key={u} value={u}>{n}</option>)}</datalist>
      {nome && <p className="ajuda">Página: {nome}</p>}
    </>
  );
}

function CampoYoutube({ id, valor, mudar, travado, invalido }: Props<'youtube'>) {
  const codigo = idYoutube(valor);
  return (
    <div className="youtube">
      <input id={id} value={valor ?? ''} disabled={travado} placeholder="https://youtu.be/…" autoCapitalize="none" spellCheck={false} aria-invalid={invalido || undefined} onChange={(e) => mudar(e.target.value.trim())} />
      {codigo && <a href={`https://www.youtube.com/watch?v=${codigo}`} target="_blank" rel="noopener"><img src={`https://i.ytimg.com/vi/${codigo}/mqdefault.jpg`} alt="Capa do vídeo no YouTube" width="160" height="90" /></a>}
    </div>
  );
}

/** A frente da igreja no Street View. O endereço da página vira na hora o da janela que o Google deixa pôr no site. */
function CampoVista({ campo, id, valor, mudar, travado, invalido }: Props<'vista'>) {
  const vista = vistaDaRua(valor);
  return (
    <div className="vista-rua">
      <input id={id} value={valor ?? ''} disabled={travado} placeholder="https://www.google.com/maps/@…" autoCapitalize="none" spellCheck={false} aria-invalid={invalido || undefined} aria-describedby={`${id}-ajuda`} onChange={(e) => mudar(vistaDaRua(e.target.value) || e.target.value.trim())} />
      {valor && !vista && !invalido && <p className="erro-campo">{faltaNaVista(valor)}</p>}
      {vista && <iframe key={vista} src={vista} title={campo.rotulo} inert loading="lazy" referrerPolicy="strict-origin-when-cross-origin" />}
    </div>
  );
}

function lerCoordenadas(texto: string): [number, number] | null {
  const m = texto.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/) ?? texto.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/) ?? texto.match(/(-?\d{1,2}\.\d+)\s*[,;\s]\s*(-?\d{1,3}\.\d+)/);
  return m ? [Number(m[1]), Number(m[2])] : null;
}

function CampoMapa({ campo, id, travado, valores, gravar }: Props<'mapa'>) {
  const [lat, lng] = [lerCampo(valores, campo.lat), lerCampo(valores, campo.lng)];
  const [texto, setTexto] = useState(lat != null ? `${lat}, ${lng}` : '');
  const lido = lerCoordenadas(texto);
  return (
    <>
      <input id={id} value={texto} disabled={travado} placeholder="-24.0058, -46.4028" spellCheck={false} onChange={(e) => {
        setTexto(e.target.value);
        const c = lerCoordenadas(e.target.value);
        if (c) gravar({ [campo.lat]: c[0], [campo.lng]: c[1] });
        else if (!e.target.value.trim()) gravar({ [campo.lat]: null, [campo.lng]: null });
      }} />
      {texto && !lido && <p className="erro-campo">Não achei as coordenadas neste texto. Cole os dois números, como -24.0058, -46.4028.</p>}
      {lat != null && <a className="siga" href={`https://www.google.com/maps/search/?api=1&query=${lat},${lng}`} target="_blank" rel="noopener"><span>Conferir no mapa</span></a>}
    </>
  );
}

// ---------------------------------------------------------------- escolhas

function CampoEscolha({ campo, id, valor, mudar, travado }: Props<'escolha'>) {
  if (campo.opcoes.length > 4 && !campo.opcoes[0][2]) {
    return <select id={id} aria-labelledby={`${id}-rotulo`} value={valor ?? ''} disabled={travado} onChange={(e) => mudar(e.target.value)}>{campo.opcoes.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select>;
  }
  return (
    <div className="opcoes" role="radiogroup" aria-labelledby={`${id}-rotulo`} data-explica={campo.opcoes[0][2] ? '' : undefined}>
      {campo.opcoes.map(([v, n, explica]) => (
        <label key={v}><input type="radio" name={id} checked={valor === v} disabled={travado} onChange={() => mudar(v)} /><span><b>{n}</b>{explica && <small>{explica}</small>}</span></label>
      ))}
    </div>
  );
}

const CORES: [string, string][] = [['branco', 'Branco'], ['papel', 'Papel'], ['ouro', 'Amarelo'], ['preto', 'Preto']];
function CampoCor({ id, valor, mudar, travado }: Props<'cor'>) {
  return (
    <div className="cores" role="radiogroup" aria-labelledby={`${id}-rotulo`}>
      {CORES.map(([v, n]) => <label key={v} className={v}><input type="radio" name={id} checked={(valor ?? 'branco') === v} disabled={travado} onChange={() => mudar(v)} /><span>{n}</span></label>)}
    </div>
  );
}

function CampoRelacao({ campo, id, valor, mudar, travado, valores }: Props<'relacao'>) {
  const linhas = usarTabela(campo.tabela, campo.ordem);
  const rotulos = useMemo(() => rotular(linhas ?? [], campo.nomeDe), [linhas, campo.nomeDe]);
  const opcoes = (linhas ?? []).filter((l) => l.id === valor || !campo.filtro || campo.filtro(l, valores));
  return (
    <select id={id} value={valor ?? ''} disabled={travado || !linhas} onChange={(e) => mudar(e.target.value || null)}>
      <option value="">{linhas ? campo.vazio : 'Carregando…'}</option>
      {opcoes.map((l) => <option key={l.id} value={l.id}>{rotulos.get(l.id)}</option>)}
    </select>
  );
}

// ---------------------------------------------------------------- mídia

function CampoImagem({ id, valor, mudar, travado, invalido }: Props<'imagem'>) {
  const { mapa } = usarMidias();
  const podeEnviar = usarAcesso().nivel('midias') === 2;
  const [janela, setJanela] = useState<'escolher' | 'foco' | null>(null);
  const [sobre, setSobre] = useState(false);
  const { andamento, enviar } = usarEnvio((m) => mudar(m[0].id));
  const arquivo = useRef<HTMLInputElement>(null);
  const m = valor ? mapa.get(valor) : undefined;
  return (
    <div
      className="imagem"
      data-sobre={sobre || undefined}
      data-invalido={invalido || undefined}
      onDragOver={(e) => { if (!travado && podeEnviar && e.dataTransfer.types.includes('Files')) { e.preventDefault(); setSobre(true); } }}
      onDragLeave={() => setSobre(false)}
      onDrop={(e) => { if (travado || !podeEnviar) return; e.preventDefault(); setSobre(false); enviar([...e.dataTransfer.files].slice(0, 1)); }}
    >
      {m ? <button type="button" className="imagem-ver" disabled={travado || !podeEnviar} onClick={() => setJanela('foco')} aria-label="Ajustar o ponto principal e a descrição da foto"><Miniatura id={m.id} largura={960} /></button>
        : <div className="imagem-vazia">{andamento ? 'Enviando a foto…' : 'Nenhuma foto'}</div>}
      {!travado && (
        <div className="imagem-acoes">
          {podeEnviar && <><input ref={arquivo} type="file" hidden accept={ACEITA_IMAGEM} onChange={(e) => { enviar(e.target.files!); e.target.value = ''; }} /><Botao icone="mais" ocupado={Boolean(andamento)} onClick={() => arquivo.current!.click()}>{m ? 'Enviar outra' : 'Enviar foto'}</Botao></>}
          <Botao id={id} icone="foto" onClick={() => setJanela('escolher')}>Escolher da biblioteca</Botao>
          {m && podeEnviar && <Botao estilo="texto" onClick={() => setJanela('foco')}>Ajustar corte e descrição</Botao>}
          {m && <Botao estilo="texto" onClick={() => mudar(null)}>Tirar a foto</Botao>}
        </div>
      )}
      {janela === 'escolher' && <EscolherMidia aoEscolher={([novo]) => mudar(novo)} aoFechar={() => setJanela(null)} />}
      {janela === 'foco' && m && <AjustarFoto id={m.id} aoFechar={() => setJanela(null)} />}
    </div>
  );
}

function AjustarFoto({ id, aoFechar }: { id: string; aoFechar: () => void }) {
  const m = usarMidias().mapa.get(id)!;
  const [alt, setAlt] = useState(m.alt);
  const terminar = async () => {
    try { if (alt.trim() !== m.alt) await alterar('midias', id, { alt: alt.trim() }); aoFechar(); } catch (e) { avisarErro(e); }
  };
  return (
    <Dialogo titulo="Corte e descrição da foto" aoFechar={aoFechar} pe={<Botao estilo="forte" onClick={terminar}>Pronto</Botao>}>
      <div className="formulario">
        <Foco midia={m} />
        <p className="miudo">Toque no ponto mais importante. Ele continua aparecendo quando a foto é cortada para caber na tela.</p>
        <div className="campo"><label htmlFor="af-alt">Descrição da foto</label><textarea id="af-alt" rows={2} maxLength={300} value={alt} onChange={(e) => setAlt(e.target.value)} /><p className="ajuda">Conte em uma frase o que aparece. Quem não enxerga ouve esta descrição.</p></div>
      </div>
    </Dialogo>
  );
}

function CampoImagens({ id, valor, mudar, travado }: Props<'imagens'>) {
  const [abrir, setAbrir] = useState(false);
  const itens = ((valor ?? []) as string[]).map((x, i) => ({ id: `${x}-${i}`, midia: x }));
  const definir = (l: typeof itens) => mudar(l.map((x) => x.midia));
  return (
    <div className="imagens">
      {itens.length > 0 && <Ordenavel grade itens={itens} aoMudar={definir} chave={(x) => x.midia}>{(x) => <><Miniatura id={x.midia} largura={480} />{!travado && <BotaoIcone icone="fechar" rotulo="Tirar esta foto" onClick={() => definir(itens.filter((y) => y !== x))} />}</>}</Ordenavel>}
      {!travado && <Botao id={id} icone="mais" onClick={() => setAbrir(true)}>Adicionar fotos</Botao>}
      {abrir && <EscolherMidia varias aoEscolher={(ids) => mudar([...new Set([...(valor ?? []), ...ids])])} aoFechar={() => setAbrir(false)} />}
    </div>
  );
}

/** Guarda o endereço do arquivo (música, filme, imagem de compartilhamento). */
function CampoArquivo({ campo, id, valor, mudar, travado }: Props<'arquivo'>) {
  const { mapa } = usarMidias();
  const [abrir, setAbrir] = useState(false);
  return (
    <div className="arquivo">
      {valor && (campo.midia === 'audio' ? <audio controls preload="none" src={valor} /> : campo.midia === 'video' ? <video controls preload="none" src={valor} /> : <img src={valor} alt="" />)}
      {!travado && (
        <div className="imagem-acoes">
          <Botao id={id} icone="foto" onClick={() => setAbrir(true)}>{valor ? 'Trocar' : 'Escolher'}</Botao>
          {valor && <Botao estilo="texto" onClick={() => mudar('')}>Tirar</Botao>}
        </div>
      )}
      {abrir && <EscolherMidia tipo={campo.midia} aoEscolher={([novo]) => { const m = mapa.get(novo); if (m) mudar(urlMidia(m, 1600)); else listar('midias', { filtro: (q) => q.eq('id', novo) }).then(([l]) => mudar(urlMidia(l as never, 1600)), avisarErro); }} aoFechar={() => setAbrir(false)} />}
    </div>
  );
}

function CampoAnexo({ id, valor, travado, valores, gravar }: Props<'anexo'>) {
  const arquivo = useRef<HTMLInputElement>(null);
  const [ocupado, setOcupado] = useState(false);
  const enviar = async (f?: File) => {
    if (!f) return;
    setOcupado(true);
    try { gravar(await enviarMaterial(f)); } catch (e) { avisarErro(e); }
    setOcupado(false);
  };
  return (
    <div className="arquivo">
      {valor && <p className="anexo"><Icone nome="certo" />{valores.arquivo_nome}<small>{tamanho(valores.bytes ?? 0)}</small></p>}
      {!travado && (
        <div className="imagem-acoes">
          <input ref={arquivo} type="file" hidden onChange={(e) => { enviar(e.target.files?.[0]); e.target.value = ''; }} />
          <Botao id={id} icone="mais" ocupado={ocupado} onClick={() => arquivo.current!.click()}>{ocupado ? 'Enviando…' : valor ? 'Trocar o arquivo' : 'Enviar arquivo'}</Botao>
          {valor && <Botao estilo="texto" onClick={() => gravar({ arquivo: '', arquivo_nome: '', bytes: 0 })}>Tirar</Botao>}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- listas

let contador = 0;
const chaves = new WeakMap<object, string>();
/** Identidade estável para itens que não têm id: acompanha o item enquanto ele é editado. */
const chaveDe = (o: object) => { let k = chaves.get(o); if (!k) chaves.set(o, (k = `i${++contador}`)); return k; };

function ItemAberto({ titulo, nome, aberto, aoAbrir, aoTirar, aoCopiar, travado, children }: { titulo: string; nome?: string; aberto: boolean; aoAbrir: () => void; aoTirar: () => void; aoCopiar?: () => void; travado: boolean; children: ReactNode }) {
  return (
    <div className="item" data-aberto={aberto || undefined}>
      <div className="item-topo">
        <button type="button" className="item-titulo" aria-expanded={aberto} onClick={aoAbrir}>{nome && <small>{nome}</small>}<span>{titulo}</span><Icone nome={aberto ? 'subir' : 'descer'} /></button>
        {!travado && aoCopiar && <BotaoIcone icone="copiar" rotulo="Duplicar" onClick={aoCopiar} />}
        {!travado && <BotaoIcone icone="lixo" rotulo="Excluir" onClick={aoTirar} />}
      </div>
      {aberto && <div className="item-corpo">{children}</div>}
    </div>
  );
}

/** Quando a pessoa tenta salvar com algo faltando, abre o item que precisa de atenção. */
function usarAbrirErro(invalido: boolean, achar: () => string | undefined, abrir: (chave: string) => void) {
  useEffect(() => {
    const chave = invalido ? achar() : undefined;
    if (chave) abrir(chave);
    // Só interessa o momento em que o erro aparece.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [invalido]);
}

function CampoLista({ campo, valor, mudar, travado, invalido }: Props<'lista'>) {
  const itens = (valor ?? []) as Valores[];
  const [aberto, setAberto] = useState<string | null>(null);
  const camposDe = (item: Valores) => (typeof campo.campos === 'function' ? campo.campos(item) : campo.campos);
  const errosDe = (item: Valores) => validar(camposDe(item), item);
  usarAbrirErro(invalido, () => { const ruim = itens.find((i) => Object.keys(errosDe(i)).length); return ruim && chaveDe(ruim); }, setAberto);
  const trocar = (i: number, novo: Valores) => { chaves.set(novo, chaveDe(itens[i])); mudar(itens.map((x, j) => (j === i ? novo : x))); };
  const incluir = (item: Valores, i = itens.length) => { setAberto(chaveDe(item)); mudar([...itens.slice(0, i), item, ...itens.slice(i)]); };
  return (
    <div className="lista">
      {itens.length > 0 && (
        <Ordenavel itens={itens} aoMudar={mudar} chave={chaveDe} nome={campo.resumo}>
          {(item, i) => (
            <ItemAberto titulo={campo.resumo(item) || `${campo.um} ${i + 1}`} aberto={aberto === chaveDe(item)} travado={travado} aoAbrir={() => setAberto(aberto === chaveDe(item) ? null : chaveDe(item))} aoCopiar={() => incluir(structuredClone(item), i + 1)} aoTirar={() => mudar(itens.filter((x) => x !== item))}>
              <Campos campos={camposDe(item)} valores={item} erros={invalido ? errosDe(item) : undefined} aoMudar={(v) => trocar(i, v)} travado={travado} />
            </ItemAberto>
          )}
        </Ordenavel>
      )}
      {!travado && <Botao icone="mais" onClick={() => incluir(campo.criar())}>Adicionar {campo.um.toLowerCase()}</Botao>}
    </div>
  );
}

function CampoTextos({ campo, id, valor, mudar, travado }: Props<'textos'>) {
  const textos = (valor ?? []) as string[];
  const [itens, setItens] = useState(() => textos.map((texto) => ({ id: `t${++contador}`, texto })));
  if (itens.map((i) => i.texto).join('\u0000') !== textos.join('\u0000')) setItens(textos.map((texto) => ({ id: `t${++contador}`, texto })));
  const definir = (l: typeof itens) => { setItens(l); mudar(l.map((x) => x.texto)); };
  return (
    <div className="lista textos">
      <Ordenavel itens={itens} aoMudar={definir} nome={(x) => x.texto}>
        {(x, i) => <><input id={i === 0 ? id : undefined} aria-label={`${campo.um} ${i + 1}`} value={x.texto} disabled={travado} onChange={(e) => definir(itens.map((y) => (y.id === x.id ? { ...y, texto: e.target.value } : y)))} />{!travado && itens.length > (campo.minimo ?? 0) && <BotaoIcone icone="fechar" rotulo={`Tirar ${x.texto || campo.um}`} onClick={() => definir(itens.filter((y) => y.id !== x.id))} />}</>}
      </Ordenavel>
      {!travado && itens.length < (campo.maximo ?? 50) && <Botao icone="mais" onClick={() => definir([...itens, { id: `t${++contador}`, texto: '' }])}>Adicionar {campo.um.toLowerCase()}</Botao>}
    </div>
  );
}

function resumoDoBloco(b: Bloco): string {
  const fotos = (b.midias as string[] | undefined)?.length;
  return textoPuro(String(b.titulo || b.texto || b.legenda || b.rotulo || ''), 70)
    || (faltaNoBloco(b) ? 'Falta preencher' : fotos ? `${fotos} ${fotos === 1 ? 'foto' : 'fotos'}` : b.tipo === 'imagem' ? 'Sem legenda' : 'Sem título');
}

function CampoBlocos({ valor, mudar, travado, invalido }: Props<'blocos'>) {
  const blocos = (valor ?? []) as Bloco[];
  const [aberto, setAberto] = useState<string | null>(null);
  usarAbrirErro(invalido, () => blocos.find(faltaNoBloco)?.id, setAberto);
  const [escolhendo, setEscolhendo] = useState(false);
  const incluir = (tipo: TipoBloco) => {
    const novo = { ...structuredClone(BLOCOS[tipo].padrao), id: crypto.randomUUID(), tipo } as Bloco;
    mudar([...blocos, novo]);
    setAberto(novo.id);
    setEscolhendo(false);
  };
  return (
    <div className="lista blocos">
      {blocos.length > 0 && (
        <Ordenavel itens={blocos} aoMudar={mudar} nome={(b) => BLOCOS[b.tipo]?.nome ?? ''}>
          {(b, i) => BLOCOS[b.tipo] ? (
            <ItemAberto nome={BLOCOS[b.tipo].nome} titulo={resumoDoBloco(b)} aberto={aberto === b.id} travado={travado} aoAbrir={() => setAberto(aberto === b.id ? null : b.id)}
              aoCopiar={() => mudar([...blocos.slice(0, i + 1), { ...structuredClone(b), id: crypto.randomUUID() }, ...blocos.slice(i + 1)])}
              aoTirar={async () => { if (await confirmar({ titulo: 'Tirar esta seção?', texto: 'Ela sai da página quando você salvar.', sim: 'Tirar', perigo: true })) mudar(blocos.filter((x) => x.id !== b.id)); }}>
              <Campos campos={BLOCOS[b.tipo].campos} valores={b} erros={invalido ? validar(BLOCOS[b.tipo].campos, b) : undefined} aoMudar={(v) => mudar(blocos.map((x) => (x.id === b.id ? (v as Bloco) : x)))} travado={travado} />
            </ItemAberto>
          ) : null}
        </Ordenavel>
      )}
      {!travado && (escolhendo ? (
        <div className="tipos-bloco" role="group" aria-label="Escolha o tipo de seção">
          {ORDEM_DOS_BLOCOS.map((t) => <button key={t} type="button" onClick={() => incluir(t)}><b>{BLOCOS[t].nome}</b><small>{BLOCOS[t].explicacao}</small></button>)}
          <Botao estilo="texto" onClick={() => setEscolhendo(false)}>Cancelar</Botao>
        </div>
      ) : <Botao icone="mais" onClick={() => setEscolhendo(true)}>Adicionar seção</Botao>)}
    </div>
  );
}

// ---------------------------------------------------------------- formulário

function Editor(p: Props<any>) {
  const { campo: c, id, valor, mudar, travado, invalido } = p;
  const comum = { id, disabled: travado, 'aria-invalid': invalido || undefined, 'aria-describedby': c.ajuda ? `${id}-ajuda` : undefined };
  switch (c.tipo) {
    case 'texto': return <input {...comum} type={c.modo ?? 'text'} value={valor ?? ''} maxLength={c.max ?? 240} placeholder={c.exemplo} onChange={(e) => mudar(e.target.value)} />;
    case 'paragrafo': return <Area {...comum} valor={valor ?? ''} linhas={c.linhas ?? 3} maxLength={c.max} placeholder={c.exemplo} aoMudar={mudar} />;
    case 'numero': return <div className="numero"><input {...comum} type="number" inputMode="numeric" value={valor ?? ''} min={c.minimo} max={c.maximo} onChange={(e) => mudar(e.target.value === '' ? null : Number(e.target.value))} />{c.sufixo && <span>{c.sufixo}</span>}</div>;
    case 'data': return <input {...comum} type="date" value={valor ?? ''} onChange={(e) => mudar(e.target.value || null)} />;
    default: {
      const Proprio = EDITORES[c.tipo] as ComponentType<Props<any>> | undefined;
      return Proprio ? <Proprio {...p} /> : null;
    }
  }
}

/** O navegador só entrega a data completa: enquanto a pessoa digita, o que ela escreveu fica guardado aqui. */
function CampoDataHora({ id, valor, mudar, travado, invalido }: Props<'datahora'>) {
  const [texto, setTexto] = useState(paraCampoLocal(valor));
  const [base, setBase] = useState(valor);
  if (valor !== base) { setBase(valor); setTexto(paraCampoLocal(valor)); }
  return <input id={id} type="datetime-local" value={texto} disabled={travado} aria-invalid={invalido || undefined} onChange={(e) => { const v = deCampoLocal(e.target.value); setTexto(e.target.value); setBase(v); mudar(v); }} />;
}

/** Campos com editor próprio. Os simples (texto, número, data) ficam direto em Editor. */
const EDITORES: { [T in Campo['tipo']]?: ComponentType<Props<T>> } = {
  datahora: CampoDataHora, rico: CampoRico, escolha: CampoEscolha, cor: CampoCor, relacao: CampoRelacao, imagem: CampoImagem, imagens: CampoImagens, arquivo: CampoArquivo,
  anexo: CampoAnexo, endereco: CampoEndereco, link: CampoLink, youtube: CampoYoutube, vista: CampoVista, mapa: CampoMapa, lista: CampoLista, textos: CampoTextos, blocos: CampoBlocos,
};

const SEM_LABEL = new Set<Campo['tipo']>(['escolha', 'cor', 'lista', 'textos', 'blocos', 'imagem', 'imagens', 'arquivo', 'anexo']);

interface PropsCampos {
  campos: Campo[];
  valores: Valores;
  aoMudar: (v: Valores) => void;
  erros?: Record<string, string>;
  travado?: boolean;
  novo?: boolean;
}

export function Campos({ campos, valores, aoMudar, erros = {}, travado = false, novo = false }: PropsCampos) {
  const base = useId();
  const recente = useRef(valores);
  recente.current = valores;
  const gravar = (mudancas: Valores) => {
    const v = Object.entries(mudancas).reduce((o, [k, x]) => gravarCampo(o, k, x), recente.current);
    recente.current = v;
    aoMudar(v);
  };
  const visiveis = useMemo(() => campos.filter((c) => !c.quando || c.quando(valores)), [campos, valores]);
  return (
    <div className="campos">
      {visiveis.map((c) => {
        const id = `${base}${c.nome}`;
        const erro = erros[c.nome];
        const editor = <Editor campo={c} id={id} valor={c.tipo === 'mapa' ? null : lerCampo(valores, c.nome)} mudar={(v) => gravar({ [c.nome]: v })} gravar={gravar} valores={valores} travado={travado} invalido={Boolean(erro)} novo={novo} />;
        return (
          <div key={c.nome} className="campo" data-tipo={c.tipo} data-largura={c.largura} data-campo={c.nome} data-erro={erro ? '' : undefined}>
            {c.tipo === 'sim_nao'
              ? <label className="chave"><input type="checkbox" role="switch" checked={Boolean(lerCampo(valores, c.nome))} disabled={travado} onChange={(e) => gravar({ [c.nome]: e.target.checked })} /><span>{c.rotulo}</span></label>
              : <>{SEM_LABEL.has(c.tipo) ? <span className="rotulo" id={`${id}-rotulo`}>{c.rotulo}{c.obrigatorio && <Falta />}</span> : <label htmlFor={id}>{c.rotulo}{c.obrigatorio && <Falta />}</label>}{editor}</>}
            {c.ajuda && <p className="ajuda" id={`${id}-ajuda`}>{c.ajuda}</p>}
            {erro && <p className="erro-campo" role="alert">{erro}</p>}
          </div>
        );
      })}
    </div>
  );
}

const Falta = () => <><span aria-hidden="true" className="obrigatorio"> *</span><span className="so-leitor"> (obrigatório)</span></>;
