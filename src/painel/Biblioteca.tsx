import { useEffect, useMemo, useRef, useState } from 'react';
import { urlMidia } from '../dominio/midia';
import { banco } from './cliente';
import { alterar, excluir, rpc, traduzirErro } from './dados';
import { ACEITA_IMAGEM, ACEITA_TUDO, arquivosDaMidia, enviarArquivo, tamanho, usarMidias, type MidiaDoPainel } from './midias';
import { NOME_DA_TABELA } from './catalogo';
import { usarAcesso } from './acesso';
import { avisar, avisarErro, Botao, Busca, Carregando, combina, confirmar, copiar, Dialogo, Falha, Filtros, Icone, Vazio } from './ui';

type Tipo = MidiaDoPainel['tipo'];
const NOME_DO_TIPO: Record<Tipo, string> = { imagem: 'Fotos', audio: 'Músicas', video: 'Vídeos', arquivo: 'Arquivos' };
const PASSO = 60;

// ---------------------------------------------------------------- envio

/** Envia vários arquivos, um de cada vez, e conta o andamento. */
export function usarEnvio(aoEnviar?: (m: MidiaDoPainel[]) => void) {
  const [andamento, setAndamento] = useState<{ feitos: number; total: number } | null>(null);
  const enviar = async (lista: FileList | File[]) => {
    const arquivos = [...lista];
    if (!arquivos.length) return;
    const prontos: MidiaDoPainel[] = [];
    setAndamento({ feitos: 0, total: arquivos.length });
    for (const [i, a] of arquivos.entries()) {
      try { prontos.push(await enviarArquivo(a)); } catch (e) { avisarErro(e); }
      setAndamento({ feitos: i + 1, total: arquivos.length });
    }
    setAndamento(null);
    if (prontos.length) {
      avisar(prontos.length === 1 ? 'Arquivo enviado.' : `${prontos.length} arquivos enviados.`);
      aoEnviar?.(prontos);
    }
  };
  return { andamento, enviar };
}

export function Soltar({ aoEnviar, tudo = false, varios = true, children }: { aoEnviar?: (m: MidiaDoPainel[]) => void; tudo?: boolean; varios?: boolean; children?: React.ReactNode }) {
  const campo = useRef<HTMLInputElement>(null);
  const [sobre, setSobre] = useState(false);
  const { andamento, enviar } = usarEnvio(aoEnviar);
  return (
    <div
      className="soltar"
      data-sobre={sobre || undefined}
      onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setSobre(true); } }}
      onDragLeave={() => setSobre(false)}
      onDrop={(e) => { e.preventDefault(); setSobre(false); enviar(e.dataTransfer.files); }}
    >
      <input ref={campo} type="file" hidden multiple={varios} accept={tudo ? ACEITA_TUDO : ACEITA_IMAGEM} onChange={(e) => { enviar(e.target.files!); e.target.value = ''; }} />
      {andamento
        ? <p role="status">Enviando {Math.min(andamento.feitos + 1, andamento.total)} de {andamento.total}<progress max={andamento.total} value={andamento.feitos} /></p>
        : <><Botao icone="mais" onClick={() => campo.current!.click()}>{tudo ? 'Enviar arquivos' : varios ? 'Enviar fotos' : 'Enviar foto'}</Botao><span className="miudo">ou arraste para cá</span></>}
      {children}
    </div>
  );
}

// ---------------------------------------------------------------- grade

interface PropsGrade { tipo?: Tipo; escolhidos: string[]; aoTocar: (m: MidiaDoPainel) => void; tudo?: boolean; aoEnviar?: (m: MidiaDoPainel[]) => void }

function Grade({ tipo, escolhidos, aoTocar, tudo, aoEnviar }: PropsGrade) {
  const { lista, erro, carregando } = usarMidias();
  const podeEnviar = usarAcesso().nivel('midias') === 2;
  const [procura, setProcura] = useState('');
  const [qual, setQual] = useState<Tipo>(tipo ?? 'imagem');
  const [quantas, setQuantas] = useState(PASSO);
  const totais = useMemo(() => lista.reduce<Record<string, number>>((n, m) => ({ ...n, [m.tipo]: (n[m.tipo] ?? 0) + 1 }), {}), [lista]);
  const achadas = useMemo(() => lista.filter((m) => m.tipo === qual && combina(`${m.titulo} ${m.alt} ${m.caminho.replace(/[-/]/g, ' ')}`, procura)), [lista, qual, procura]);
  useEffect(() => setQuantas(PASSO), [qual, procura]);
  if (erro) return <Falha erro={erro} />;
  return (
    <div className="biblioteca">
      <div className="biblioteca-topo">
        <Busca valor={procura} aoMudar={setProcura} rotulo="Procurar" />
        {!tipo && <Filtros rotulo="Tipo de arquivo" valor={qual} aoMudar={setQual} opcoes={(Object.keys(NOME_DO_TIPO) as Tipo[]).map((t) => ({ chave: t, nome: NOME_DO_TIPO[t], total: totais[t] ?? 0 }))} />}
        {podeEnviar && <Soltar tudo={tudo} aoEnviar={aoEnviar} />}
      </div>
      {carregando ? <Carregando linhas={3} /> : !achadas.length ? (
        <Vazio titulo={procura ? 'Nada com esse nome' : 'Nenhum arquivo por aqui'}><p>{procura ? 'Tente outra palavra.' : 'O que você enviar aparece aqui para usar em qualquer parte do site.'}</p></Vazio>
      ) : (
        <ul className="midias" data-tipo={qual}>
          {achadas.slice(0, quantas).map((m) => {
            const n = escolhidos.indexOf(m.id);
            return (
              <li key={m.id}>
                <button type="button" aria-pressed={n >= 0} onClick={() => aoTocar(m)} title={m.titulo || m.alt}>
                  {m.tipo === 'imagem' ? <img src={urlMidia(m, 320)} alt={m.alt || m.titulo || 'Foto sem descrição'} loading="lazy" style={{ backgroundColor: m.cor }} /> : <span className="midia-arquivo"><b>{m.ext.toUpperCase()}</b>{m.titulo || m.caminho.split('/').pop()}</span>}
                  {n >= 0 && <i>{escolhidos.length > 1 ? n + 1 : <Icone nome="certo" />}</i>}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {achadas.length > quantas && <Botao onClick={() => setQuantas((q) => q + PASSO)}>Mostrar mais {Math.min(PASSO, achadas.length - quantas)}</Botao>}
    </div>
  );
}

// ---------------------------------------------------------------- escolher

/** Janela para escolher uma ou várias mídias, ou enviar novas. */
export function EscolherMidia({ tipo = 'imagem', varias = false, aoEscolher, aoFechar }: { tipo?: Tipo; varias?: boolean; aoEscolher: (ids: string[]) => void; aoFechar: () => void }) {
  const [escolhidos, setEscolhidos] = useState<string[]>([]);
  const terminar = (ids: string[]) => { aoEscolher(ids); aoFechar(); };
  return (
    <Dialogo
      largo
      titulo={varias ? 'Escolher fotos' : tipo === 'imagem' ? 'Escolher foto' : 'Escolher arquivo'}
      aoFechar={aoFechar}
      pe={varias ? <><Botao estilo="forte" disabled={!escolhidos.length} onClick={() => terminar(escolhidos)}>{escolhidos.length ? `Usar ${escolhidos.length} ${escolhidos.length === 1 ? 'foto' : 'fotos'}` : 'Escolha as fotos'}</Botao><Botao estilo="texto" onClick={aoFechar}>Cancelar</Botao></> : undefined}
    >
      <Grade
        tipo={tipo}
        tudo={tipo !== 'imagem'}
        escolhidos={escolhidos}
        aoTocar={(m) => (varias ? setEscolhidos((e) => (e.includes(m.id) ? e.filter((x) => x !== m.id) : [...e, m.id])) : terminar([m.id]))}
        aoEnviar={(novas) => (varias ? setEscolhidos((e) => [...e, ...novas.map((n) => n.id).filter((id) => !e.includes(id))]) : terminar([novas[0].id]))}
      />
    </Dialogo>
  );
}

// ---------------------------------------------------------------- foco e detalhes

/** Marca o ponto da foto que nunca pode ser cortado. */
export function Foco({ midia, travado = false }: { midia: MidiaDoPainel; travado?: boolean }) {
  const [foco, setFoco] = useState(midia.foco);
  useEffect(() => setFoco(midia.foco), [midia]);
  const salvar = async (novo: [number, number]) => {
    setFoco(novo);
    try { await alterar('midias', midia.id, { foco: novo }); } catch (e) { setFoco(midia.foco); avisarErro(e); }
  };
  const limitar = (n: number) => Math.min(100, Math.max(0, Math.round(n)));
  return (
    <button
      type="button"
      className="foco"
      disabled={travado}
      aria-label={`Ponto principal da foto: ${foco[0]}% da largura e ${foco[1]}% da altura. Use as setas para ajustar.`}
      onClick={(e) => {
        if (!e.detail) return;
        const r = e.currentTarget.getBoundingClientRect();
        salvar([limitar(((e.clientX - r.left) / r.width) * 100), limitar(((e.clientY - r.top) / r.height) * 100)]);
      }}
      onKeyDown={(e) => {
        const passo = { ArrowLeft: [-5, 0], ArrowRight: [5, 0], ArrowUp: [0, -5], ArrowDown: [0, 5] }[e.key];
        if (passo) { e.preventDefault(); salvar([limitar(foco[0] + passo[0]), limitar(foco[1] + passo[1])]); }
      }}
    >
      <img src={urlMidia(midia, 960)} alt="" style={{ backgroundColor: midia.cor }} />
      {!travado && <i style={{ left: `${foco[0]}%`, top: `${foco[1]}%` }} />}
    </button>
  );
}

function Detalhes({ midia, aoFechar }: { midia: MidiaDoPainel; aoFechar: () => void }) {
  const [alt, setAlt] = useState(midia.alt);
  const [titulo, setTitulo] = useState(midia.titulo);
  const [ocupado, setOcupado] = useState(false);
  const [uso, setUso] = useState<{ tabela: string; registro_id: string; titulo: string }[] | null>(null);
  useEffect(() => { rpc<{ tabela: string; registro_id: string; titulo: string }[]>('uso_da_midia', { p_id: midia.id }).then(setUso).catch(() => setUso([])); }, [midia.id]);
  const endereco = new URL(urlMidia(midia, 1600), location.origin).href;

  const salvar = async () => {
    setOcupado(true);
    try { await alterar('midias', midia.id, { alt: alt.trim(), titulo: titulo.trim() }); avisar('Mídia salva.'); aoFechar(); } catch (e) { avisarErro(e); }
    setOcupado(false);
  };
  const apagar = async () => {
    const onde = uso?.length ? `Ela aparece em: ${uso.map((u) => u.titulo).join(', ')}. Esses lugares ficam sem a foto.` : 'Ela não aparece em nenhuma página.';
    if (!(await confirmar({ titulo: 'Excluir esta mídia?', texto: onde, sim: 'Excluir', perigo: true }))) return;
    setOcupado(true);
    try {
      await excluir('midias', midia.id);
      const arquivos = arquivosDaMidia(midia);
      if (arquivos.length) {
        const { error } = await banco.storage.from('midia').remove(arquivos);
        if (error) throw traduzirErro({ message: error.message });
      }
      avisar('Mídia excluída.');
      aoFechar();
    } catch (e) { avisarErro(e); }
    setOcupado(false);
  };

  return (
    <Dialogo titulo="Detalhes da mídia" largo aoFechar={aoFechar} pe={<><Botao estilo="forte" ocupado={ocupado} onClick={salvar}>Salvar</Botao><Botao estilo="perigo" icone="lixo" disabled={ocupado} onClick={apagar}>Excluir</Botao></>}>
      <div className="detalhes">
        <div>
          {midia.tipo === 'imagem' ? <><Foco midia={midia} /><p className="miudo">Toque no ponto mais importante da foto. Ele continua aparecendo quando a foto é cortada para caber na tela.</p></>
            : midia.tipo === 'audio' ? <audio controls src={endereco} /> : midia.tipo === 'video' ? <video controls src={endereco} /> : <a className="b b-linha" href={endereco} target="_blank" rel="noopener"><Icone nome="abrir" /><span>Abrir o arquivo</span></a>}
        </div>
        <div className="formulario">
          <div className="campo"><label htmlFor="m-titulo">Nome na biblioteca</label><input id="m-titulo" value={titulo} maxLength={160} onChange={(e) => setTitulo(e.target.value)} /></div>
          {midia.tipo === 'imagem' && <div className="campo"><label htmlFor="m-alt">Descrição da foto</label><textarea id="m-alt" value={alt} rows={3} maxLength={300} onChange={(e) => setAlt(e.target.value)} /><p className="ajuda">Conte em uma frase o que aparece. Quem não enxerga ouve esta descrição.</p></div>}
          <dl className="fatos">
            <div><dt>Onde aparece</dt><dd>{uso === null ? 'Procurando…' : uso.length ? uso.map((u, i) => <span key={i}>{u.titulo} <small>({NOME_DA_TABELA[u.tabela] ?? u.tabela})</small></span>) : 'Em nenhum lugar por enquanto'}</dd></div>
            <div><dt>Tamanho</dt><dd>{midia.w ? `${midia.w} × ${midia.h} pixels` : ''} {midia.bytes ? tamanho(midia.bytes) : ''}{midia.origem === 'site' ? ' (faz parte do site original)' : ''}</dd></div>
          </dl>
          <Botao icone="copiar" onClick={() => copiar(endereco, 'Endereço copiado.')}>Copiar o endereço</Botao>
        </div>
      </div>
    </Dialogo>
  );
}

/** Conteúdo da tela "Biblioteca de mídia". */
export function BibliotecaInteira() {
  const { mapa } = usarMidias();
  const [aberta, setAberta] = useState<string | null>(null);
  const midia = aberta ? mapa.get(aberta) : undefined;
  return (
    <>
      <Grade tudo escolhidos={[]} aoTocar={(m) => setAberta(m.id)} />
      {midia && <Detalhes key={midia.id} midia={midia} aoFechar={() => setAberta(null)} />}
    </>
  );
}
