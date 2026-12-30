import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { dataPorExtenso, diaDaSemana, faixaDeHorario, hora } from '../../dominio/datas';
import { TIPOS_EVENTO } from '../../dominio/eventos';
import { linkWhatsApp } from '../../dominio/links';
import type { TipoEvento } from '../../dominio/tipos';
import { usarAcesso } from '../acesso';
import { EscolherMidia, Soltar } from '../Biblioteca';
import { alterar, criar, excluir, listar, ordenar, usarDados, usarTabela, type Linha } from '../dados';
import { Campos } from '../formulario/Campos';
import type { Campo, Valores } from '../formulario/tipos';
import { Miniatura } from '../midias';
import { rotular } from '../nomes';
import { avisar, avisarErro, Botao, BotaoIcone, Busca, Carregando, combina, confirmar, copiar, Dialogo, Filtros, Icone, Marca, Ordenavel, usarOrdem } from '../ui';

interface Props { linha: Linha; podeEditar: boolean }

function Parte({ titulo, ajuda, children }: { titulo: string; ajuda?: ReactNode; children: ReactNode }) {
  return <section className="grupo"><header><h2>{titulo}</h2>{ajuda && <p>{ajuda}</p>}</header><div className="campos">{children}</div></section>;
}

/** Roda uma ação que grava na hora e mostra o erro, se houver. */
async function tentar(acao: () => Promise<unknown>, pronto?: string): Promise<boolean> {
  try { await acao(); if (pronto) avisar(pronto); return true; } catch (e) { avisarErro(e); return false; }
}

/** Campo que grava sozinho quando a pessoa sai dele. */
function GravaSozinho({ valor, rotulo, aoGravar, exemplo, max = 120, disabled }: { valor: string; rotulo: string; aoGravar: (v: string) => void; exemplo?: string; max?: number; disabled?: boolean }) {
  const [texto, setTexto] = useState(valor);
  useEffect(() => setTexto(valor), [valor]);
  const gravar = () => { const t = texto.trim(); if (t !== valor) aoGravar(t); };
  return <input aria-label={rotulo} value={texto} maxLength={max} placeholder={exemplo} disabled={disabled} onChange={(e) => setTexto(e.target.value)} onBlur={gravar} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); gravar(); } }} />;
}

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

// ---------------------------------------------------------------- eventos

function convite(e: Linha, lugar: string): string {
  return [
    `*${e.titulo}*`, '', `${diaDaSemana(e.inicio).replace(/^./, (l) => l.toUpperCase())}, ${dataPorExtenso(e.inicio)}`, faixaDeHorario(e.inicio, e.fim), lugar,
    e.preletor && `Com ${e.preletor}`, '', TIPOS_EVENTO[e.tipo as TipoEvento].versiculo, TIPOS_EVENTO[e.tipo as TipoEvento].referencia, '', `${location.origin}/eventos/${e.slug}`,
  ].filter((l) => l !== null && l !== undefined && l !== false).join('\n').replace(/\n{3,}/g, '\n\n');
}

function baixarPlanilha(nome: string, linhas: string[][]) {
  const texto = `\uFEFF${linhas.map((l) => l.map((c) => `"${(/^[=+\-@\t\r]/.test(c) ? `'${c}` : c).replace(/"/g, '""')}"`).join(';')).join('\r\n')}`;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([texto], { type: 'text/csv;charset=utf-8' }));
  a.download = nome;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export function PresencasDoEvento({ linha: e, podeEditar }: Props) {
  const { dados } = usarDados(podeEditar ? `evento_presencas:${e.id}` : null, () => listar('evento_presencas', { filtro: (q) => q.eq('evento_id', e.id), ordem: [['criado_em', true]] }));
  const igrejas = usarTabela('congregacoes');
  if (!podeEditar) return null;
  const nomeDa = (id: string | null) => igrejas?.find((c) => c.id === id)?.nome ?? 'Visitante';
  const c = igrejas?.find((x) => x.id === e.congregacao_id);
  const lugar = e.online ? `On-line${e.local_nome ? `, ${e.local_nome}` : ''}` : [e.local_nome || (c ? `Congregação ${c.nome}` : ''), e.endereco || c?.endereco, e.cidade || c?.cidade].filter(Boolean).join(', ');
  const texto = convite(e, lugar);
  const total = (dados ?? []).reduce((n, p) => n + p.pessoas, 0);
  return (
    <>
      {e.publicado && (
        <Parte titulo="Convite" ajuda="Pronto para mandar no grupo da mocidade.">
          <pre className="convite">{texto}</pre>
          <div className="acoes"><Botao icone="copiar" onClick={() => copiar(texto, 'Convite copiado.')}>Copiar convite</Botao><a className="b b-linha" href={linkWhatsApp(texto)} target="_blank" rel="noopener"><Icone nome="abrir" /><span>Mandar pelo WhatsApp</span></a></div>
        </Parte>
      )}
      <Parte titulo="Quem confirmou" ajuda="As confirmações chegam pela página do evento.">
        {!dados ? <Carregando linhas={2} /> : !dados.length ? <p className="miudo">Ninguém confirmou ainda.</p> : (
          <>
            <p className="soma"><b>{total}</b> {total === 1 ? 'pessoa' : 'pessoas'} em {plural(dados.length, 'confirmação', 'confirmações')}</p>
            <ul className="linhas simples">
              {dados.map((p) => (
                <li key={p.id}><div className="linha"><span className="linha-texto"><b>{p.nome}</b><small>{nomeDa(p.congregacao_id)}</small></span><Marca>{plural(p.pessoas, 'pessoa', 'pessoas')}</Marca></div>
                  <BotaoIcone icone="lixo" rotulo={`Tirar ${p.nome} da lista`} onClick={async () => { if (await confirmar({ titulo: 'Tirar da lista?', texto: `${p.nome} sai das confirmações deste evento.`, sim: 'Tirar', perigo: true })) tentar(() => excluir('evento_presencas', p.id)); }} /></li>
              ))}
            </ul>
            <Botao icone="baixar" onClick={() => baixarPlanilha(`presencas-${e.slug}.csv`, [['Nome', 'Congregação', 'Pessoas', 'Confirmou em'], ...dados.map((p) => [p.nome, nomeDa(p.congregacao_id), String(p.pessoas), `${dataPorExtenso(p.criado_em)} ${hora(p.criado_em)}`])])}>Baixar planilha</Botao>
          </>
        )}
      </Parte>
    </>
  );
}

// ---------------------------------------------------------------- escolher uma pessoa

/** Escolhe um integrante cadastrado ou escreve o nome de quem ainda não está na lista. */
function NovaPessoa({ pessoas, botao, aoIncluir, primeiro = [] }: { pessoas: Linha[]; botao: string; aoIncluir: (p: { integrante_id: string | null; nome: string; funcao: string }) => Promise<boolean>; primeiro?: string[] }) {
  const [quem, setQuem] = useState('');
  const [nome, setNome] = useState('');
  const [funcao, setFuncao] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const campo = useRef<HTMLSelectElement>(null);
  const daEquipe = new Set(primeiro);
  const todas = usarTabela('integrantes', [['nome', true]]);
  const rotulos = useMemo(() => rotular(todas ?? []), [todas]);
  const incluir = async () => {
    if (!quem || (quem === 'outra' && !nome.trim())) { avisar('Escolha a pessoa ou escreva o nome dela.', { erro: true }); return; }
    setOcupado(true);
    if (await aoIncluir({ integrante_id: quem === 'outra' ? null : quem, nome: quem === 'outra' ? nome.trim() : '', funcao: funcao.trim() })) { setQuem(''); setNome(''); setFuncao(''); campo.current?.focus(); }
    setOcupado(false);
  };
  const opcao = (p: Linha) => <option key={p.id} value={p.id}>{rotulos.get(p.id) ?? p.nome}</option>;
  return (
    <div className="nova-pessoa" onKeyDown={(e) => { if (e.key === 'Enter' && e.target instanceof HTMLInputElement) { e.preventDefault(); incluir(); } }}>
      <div className="campo"><label htmlFor="np-quem">Pessoa</label>
        <select ref={campo} id="np-quem" value={quem} onChange={(e) => setQuem(e.target.value)}>
          <option value="">Escolha</option>
          {daEquipe.size > 0 && <optgroup label="Da equipe">{pessoas.filter((p) => daEquipe.has(p.id)).map(opcao)}</optgroup>}
          <optgroup label={daEquipe.size ? 'Outros integrantes' : 'Integrantes'}>{pessoas.filter((p) => !daEquipe.has(p.id)).map(opcao)}</optgroup>
          <option value="outra">Outra pessoa (escrever o nome)</option>
        </select>
      </div>
      {quem === 'outra' && <div className="campo"><label htmlFor="np-nome">Nome</label><input id="np-nome" value={nome} maxLength={120} onChange={(e) => setNome(e.target.value)} /></div>}
      <div className="campo"><label htmlFor="np-funcao">Função</label><input id="np-funcao" value={funcao} maxLength={120} placeholder="Vocal, teclado, recepção…" onChange={(e) => setFuncao(e.target.value)} /></div>
      <Botao icone="mais" ocupado={ocupado} onClick={incluir}>{botao}</Botao>
    </div>
  );
}

// ---------------------------------------------------------------- departamentos

export function EquipeDoDepartamento({ linha: d, podeEditar }: Props) {
  const { dados } = usarDados(`departamento_equipe:${d.id}`, () => listar('departamento_equipe', { filtro: (q) => q.eq('departamento_id', d.id), ordem: [['ordem', true]] }));
  const pessoas = usarTabela('integrantes', [['nome', true]]);
  const [itens, setItens] = usarOrdem(dados);
  const pessoaDe = (m: Linha) => pessoas?.find((p) => p.id === m.integrante_id);
  const nomeDe = (m: Linha) => m.nome || pessoaDe(m)?.nome || 'Sem nome';
  const naEquipe = new Set(itens.map((m) => m.integrante_id));
  if (!dados || !pessoas) return <Parte titulo="Equipe"><Carregando linhas={3} /></Parte>;
  return (
    <Parte titulo="Equipe" ajuda={podeEditar ? 'O que você muda aqui vai para o site na hora. Quem tem a função deste departamento pode cuidar desta página.' : undefined}>
      {!itens.length && <p className="miudo">Ninguém na equipe ainda.</p>}
      {podeEditar ? (
        <Ordenavel className="linhas pessoas" itens={itens} aoMudar={setItens} aoSoltar={(l) => tentar(() => ordenar('departamento_equipe', l.map((x) => x.id)))} nome={nomeDe}>
          {(m) => (
            <div className="pessoa">
              <Miniatura id={m.foto_id ?? pessoaDe(m)?.foto_id} letra={nomeDe(m)} className="retrato" />
              <b>{nomeDe(m)}</b>
              <GravaSozinho valor={m.funcao} rotulo={`Função de ${nomeDe(m)}`} exemplo="Função" aoGravar={(funcao) => tentar(() => alterar('departamento_equipe', m.id, { funcao }), 'Função salva.')} />
              <label className="chave"><input type="checkbox" role="switch" checked={m.lider} onChange={(e) => tentar(() => alterar('departamento_equipe', m.id, { lider: e.target.checked }), e.target.checked ? `${nomeDe(m)} agora lidera.` : 'Liderança retirada.')} /><span>Líder</span></label>
              <BotaoIcone icone="lixo" rotulo={`Tirar ${nomeDe(m)} da equipe`} onClick={async () => { if (await confirmar({ titulo: 'Tirar da equipe?', texto: `${nomeDe(m)} sai da equipe ${d.nome}.`, sim: 'Tirar', perigo: true })) tentar(() => excluir('departamento_equipe', m.id)); }} />
            </div>
          )}
        </Ordenavel>
      ) : <ul className="linhas simples">{itens.map((m) => <li key={m.id}><div className="linha"><Miniatura id={m.foto_id ?? pessoaDe(m)?.foto_id} letra={nomeDe(m)} className="retrato" /><span className="linha-texto"><b>{nomeDe(m)}</b><small>{m.funcao}</small></span>{m.lider && <Marca tom="ouro">Líder</Marca>}</div></li>)}</ul>}
      {podeEditar && <NovaPessoa pessoas={pessoas.filter((p) => !naEquipe.has(p.id))} botao="Colocar na equipe" aoIncluir={(p) => tentar(() => criar('departamento_equipe', { ...p, nome: p.nome || null, departamento_id: d.id, lider: false, ordem: itens.length + 1 }), 'Pessoa na equipe.')} />}
    </Parte>
  );
}

// ---------------------------------------------------------------- galeria

export function FotosDoAlbum({ linha: a, podeEditar }: Props) {
  const { dados } = usarDados(`album_fotos:${a.id}`, () => listar('album_fotos', { filtro: (q) => q.eq('album_id', a.id), ordem: [['ordem', true]] }));
  const podeEnviar = usarAcesso().nivel('midias') === 2;
  const [itens, setItens] = usarOrdem(dados);
  const [escolher, setEscolher] = useState(false);
  const incluir = (ids: string[]) => {
    const jaTem = new Set(itens.map((f) => f.midia_id));
    const novas = ids.filter((id) => !jaTem.has(id));
    if (!novas.length) { avisar('Essas fotos já estão no álbum.'); return; }
    const ultima = Math.max(0, ...itens.map((f) => f.ordem));
    tentar(() => criar('album_fotos', novas.map((midia_id, i) => ({ album_id: a.id, midia_id, legenda: '', ordem: ultima + i + 1 }))), novas.length === 1 ? 'Foto no álbum.' : `${novas.length} fotos no álbum.`);
  };
  return (
    <Parte titulo="Fotos" ajuda={podeEditar ? 'Envie várias de uma vez. O painel deixa cada foto leve para celular e computador.' : undefined}>
      {podeEditar && <Extras>{podeEnviar ? <Soltar aoEnviar={(m) => incluir(m.map((x) => x.id))} /> : null}<Botao icone="foto" onClick={() => setEscolher(true)}>Escolher da biblioteca</Botao></Extras>}
      {!dados ? <Carregando linhas={3} /> : !itens.length ? <p className="miudo">Nenhuma foto neste álbum ainda.</p> : (
        <Ordenavel grade className="fotos" itens={itens} aoMudar={setItens} aoSoltar={(l) => tentar(() => ordenar('album_fotos', l.map((x) => x.id)))} nome={(f) => f.legenda || 'foto'}>
          {(f) => (
            <>
              <Miniatura id={f.midia_id} largura={480} />
              {podeEditar && (
                <>
                  <GravaSozinho valor={f.legenda} rotulo="Legenda da foto" exemplo="Legenda" max={200} aoGravar={(legenda) => tentar(() => alterar('album_fotos', f.id, { legenda }), 'Legenda salva.')} />
                  <BotaoIcone icone="fechar" rotulo="Tirar do álbum" onClick={() => tentar(() => excluir('album_fotos', f.id), 'Foto fora do álbum. Ela continua na biblioteca.')} />
                </>
              )}
            </>
          )}
        </Ordenavel>
      )}
      {escolher && <EscolherMidia varias aoEscolher={incluir} aoFechar={() => setEscolher(false)} />}
    </Parte>
  );
}
const Extras = ({ children }: { children: ReactNode }) => <div className="acoes">{children}</div>;

// ---------------------------------------------------------------- quiz

const PERGUNTA_VAZIA = { pergunta: '', contexto: '', nivel: 'facil', opcoes: ['', '', ''], correta: 0, referencia: '' };
const CAMPOS_DA_PERGUNTA: Campo[] = [
  { nome: 'contexto', rotulo: 'Contexto', tipo: 'paragrafo', linhas: 2, ajuda: 'Uma frase antes da pergunta, se precisar.' },
  { nome: 'pergunta', rotulo: 'Pergunta', tipo: 'paragrafo', linhas: 2, obrigatorio: true },
];
const CAMPOS_DEPOIS: Campo[] = [
  { nome: 'nivel', rotulo: 'Dificuldade', tipo: 'escolha', opcoes: [['facil', 'Fácil'], ['dificil', 'Difícil']], largura: 'meia' },
  { nome: 'referencia', rotulo: 'Onde está na Bíblia', tipo: 'texto', max: 80, largura: 'meia', exemplo: 'Daniel 1:8' },
];

function EditarPergunta({ estudo, pergunta, proximo, aoFechar }: { estudo: string; pergunta: Linha | null; proximo: number; aoFechar: () => void }) {
  const [v, setV] = useState<Valores>(pergunta ?? PERGUNTA_VAZIA);
  const [ocupado, setOcupado] = useState(false);
  const [vez, setVez] = useState(0);
  // Ao escrever várias seguidas, a lista pode ainda não ter chegado com a última.
  const ultimo = useRef(0);
  const mudarOpcao = (i: number, t: string) => setV({ ...v, opcoes: v.opcoes.map((o: string, j: number) => (j === i ? t : o)) });
  const salvar = async (outra: boolean) => {
    const opcoes = v.opcoes.map((o: string) => o.trim());
    if (!v.pergunta.trim() || opcoes.some((o: string) => !o)) { avisar('Escreva a pergunta e todas as alternativas.', { erro: true }); return; }
    if (new Set(opcoes.map((o: string) => o.toLowerCase())).size < opcoes.length) { avisar('Há duas alternativas iguais.', { erro: true }); return; }
    setOcupado(true);
    const dados = { pergunta: v.pergunta.trim(), contexto: v.contexto.trim(), nivel: v.nivel, opcoes, correta: v.correta, referencia: v.referencia.trim() };
    const numero = Math.max(proximo, ultimo.current + 1);
    const ok = await tentar(() => (pergunta ? alterar('quiz_perguntas', pergunta.id, dados) : criar('quiz_perguntas', { ...dados, estudo_id: estudo, numero })), 'Pergunta salva.');
    setOcupado(false);
    if (!ok) return;
    ultimo.current = numero;
    if (outra) { setV(PERGUNTA_VAZIA); setVez(vez + 1); } else aoFechar();
  };
  return (
    <Dialogo titulo={pergunta ? `Pergunta ${pergunta.numero}` : 'Nova pergunta'} aoFechar={aoFechar} pe={<><Botao estilo="forte" ocupado={ocupado} onClick={() => salvar(false)}>Salvar</Botao>{!pergunta && <Botao ocupado={ocupado} onClick={() => salvar(true)}>Salvar e escrever outra</Botao>}</>}>
      <div className="formulario" key={vez}>
        <Campos campos={CAMPOS_DA_PERGUNTA} valores={v} aoMudar={setV} />
        <fieldset className="alternativas">
          <legend>Alternativas</legend>
          <p className="ajuda">Marque a certa. O jogo embaralha a ordem.</p>
          {v.opcoes.map((o: string, i: number) => (
            <div key={i} data-certa={v.correta === i || undefined}>
              <label><input type="radio" name="correta" checked={v.correta === i} onChange={() => setV({ ...v, correta: i })} /><span className="so-leitor">Alternativa {i + 1} é a certa</span></label>
              <input value={o} maxLength={300} aria-label={`Alternativa ${i + 1}`} placeholder={i === v.correta ? 'Resposta certa' : 'Outra alternativa'} onChange={(e) => mudarOpcao(i, e.target.value)} />
              {v.opcoes.length > 2 && <BotaoIcone icone="fechar" rotulo={`Tirar a alternativa ${i + 1}`} onClick={() => setV({ ...v, opcoes: v.opcoes.filter((_: string, j: number) => j !== i), correta: v.correta > i ? v.correta - 1 : v.correta === i ? 0 : v.correta })} />}
            </div>
          ))}
          {v.opcoes.length < 6 && <Botao icone="mais" onClick={() => setV({ ...v, opcoes: [...v.opcoes, ''] })}>Adicionar alternativa</Botao>}
        </fieldset>
        <Campos campos={CAMPOS_DEPOIS} valores={v} aoMudar={setV} />
      </div>
    </Dialogo>
  );
}

export function PerguntasDoQuiz({ linha: e, podeEditar }: Props) {
  const { dados } = usarDados(e.tipo === 'quiz' ? `quiz_perguntas:${e.id}` : null, () => listar('quiz_perguntas', { filtro: (q) => q.eq('estudo_id', e.id), ordem: [['numero', true]] }));
  const [itens, setItens] = usarOrdem(dados);
  const [aberta, setAberta] = useState<Linha | 'nova' | null>(null);
  const [procura, setProcura] = useState('');
  const [nivel, setNivel] = useState('todas');
  const vistas = useMemo(() => itens.filter((p) => (nivel === 'todas' || p.nivel === nivel) && combina(`${p.numero} ${p.pergunta} ${p.opcoes.join(' ')} ${p.referencia}`, procura)), [itens, procura, nivel]);
  if (e.tipo !== 'quiz') return null;
  const inteira = !procura && nivel === 'todas';
  const linha = (p: Linha) => (
    <>
      <button type="button" className="linha" onClick={() => setAberta(p)} disabled={!podeEditar}><span className="numero-pergunta">{p.numero}</span><span className="linha-texto"><b>{p.pergunta}</b><small>{p.opcoes[p.correta]}{p.referencia && ` · ${p.referencia}`}</small></span>{p.nivel === 'dificil' && <Marca>Difícil</Marca>}</button>
      {podeEditar && <BotaoIcone icone="lixo" rotulo={`Excluir a pergunta ${p.numero}`} onClick={async () => { if (await confirmar({ titulo: 'Excluir esta pergunta?', texto: p.pergunta, sim: 'Excluir', perigo: true })) tentar(() => excluir('quiz_perguntas', p.id), 'Pergunta excluída.'); }} />}
    </>
  );
  return (
    <Parte titulo="Perguntas" ajuda={dados && plural(dados.length, 'pergunta neste quiz.', 'perguntas neste quiz.')}>
      {podeEditar && <Extras><Botao icone="mais" onClick={() => setAberta('nova')}>Nova pergunta</Botao></Extras>}
      {!dados ? <Carregando /> : (
        <>
          {dados.length > 8 && <div className="ferramentas"><Filtros rotulo="Dificuldade" valor={nivel} aoMudar={setNivel} opcoes={[{ chave: 'todas', nome: 'Todas' }, { chave: 'facil', nome: 'Fáceis' }, { chave: 'dificil', nome: 'Difíceis' }]} /><Busca valor={procura} aoMudar={setProcura} rotulo="Procurar pergunta" /></div>}
          {inteira && podeEditar
            ? <Ordenavel className="linhas" itens={itens} aoMudar={setItens} aoSoltar={(l) => tentar(() => ordenar('quiz_perguntas', l.map((x) => x.id)))} nome={(p) => `pergunta ${p.numero}`}>{linha}</Ordenavel>
            : <ul className="linhas">{vistas.map((p) => <li key={p.id}>{linha(p)}</li>)}</ul>}
          {!vistas.length && dados.length > 0 && <p className="miudo">Nenhuma pergunta com essas palavras.</p>}
        </>
      )}
      {aberta && <EditarPergunta estudo={e.id} pergunta={aberta === 'nova' ? null : aberta} proximo={Math.max(0, ...itens.map((p) => p.numero)) + 1} aoFechar={() => setAberta(null)} />}
    </Parte>
  );
}

// ---------------------------------------------------------------- escalas

export const RESPOSTAS: Record<string, { nome: string; tom?: 'ouro' | 'vermelho' }> = { pendente: { nome: 'Sem resposta' }, confirmado: { nome: 'Confirmou', tom: 'ouro' }, nao_posso: { nome: 'Não pode', tom: 'vermelho' } };

export function textoDaEscala(e: Linha, itens: { nome: string; funcao: string }[]): string {
  return [`*${e.titulo}*`, `${diaDaSemana(e.inicio).replace(/^./, (l) => l.toUpperCase())}, ${dataPorExtenso(e.inicio)}, ${hora(e.inicio)}`, '', ...itens.map((i) => (i.funcao ? `${i.funcao}: ${i.nome}` : i.nome)), e.observacoes && `\n${e.observacoes}`, '', `Confirme pelo painel: ${location.origin}/painel`].filter((l) => typeof l === 'string').join('\n');
}

export function PessoasDaEscala({ linha: e, podeEditar }: Props) {
  const { dados } = usarDados(`escala_itens:${e.id}`, () => listar('escala_itens', { filtro: (q) => q.eq('escala_id', e.id), ordem: [['ordem', true]] }));
  const pessoas = usarTabela('integrantes', [['nome', true]]);
  const { dados: equipe } = usarDados(e.departamento_id ? `departamento_equipe:${e.departamento_id}` : null, () => listar('departamento_equipe', { filtro: (q) => q.eq('departamento_id', e.departamento_id), ordem: [['ordem', true]] }));
  const [itens, setItens] = usarOrdem(dados);
  if (!dados || !pessoas) return <Parte titulo="Pessoas"><Carregando linhas={3} /></Parte>;
  const nomeDe = (m: Linha) => m.nome || pessoas.find((p) => p.id === m.integrante_id)?.nome || 'Sem nome';
  const escalados = new Set(itens.map((m) => m.integrante_id));
  const faltam = (equipe ?? []).filter((m) => (m.integrante_id ? !escalados.has(m.integrante_id) : !itens.some((i) => i.nome === m.nome)));
  const respostas = ([['confirmado', 'confirmou', 'confirmaram'], ['nao_posso', 'não pode', 'não podem'], ['pendente', 'ainda não respondeu', 'ainda não responderam']] as const)
    .map(([r, um, varios]) => ({ n: itens.filter((i) => i.resposta === r).length, um, varios }))
    .filter((x) => x.n > 0).map((x) => plural(x.n, x.um, x.varios));
  return (
    <Parte titulo="Pessoas" ajuda={respostas.length ? `${new Intl.ListFormat('pt-BR').format(respostas)}.` : undefined}>
      {!itens.length && <p className="miudo">Ninguém escalado ainda.</p>}
      <Ordenavel className="linhas pessoas" itens={itens} aoMudar={setItens} aoSoltar={(l) => tentar(() => ordenar('escala_itens', l.map((x) => x.id)))} nome={nomeDe}>
        {(m) => (
          <div className="pessoa">
            <Miniatura id={pessoas.find((p) => p.id === m.integrante_id)?.foto_id} letra={nomeDe(m)} className="retrato" />
            <b>{nomeDe(m)}{m.motivo && <small>{m.motivo}</small>}</b>
            <GravaSozinho valor={m.funcao} rotulo={`Função de ${nomeDe(m)}`} exemplo="Função" disabled={!podeEditar} aoGravar={(funcao) => tentar(() => alterar('escala_itens', m.id, { funcao }), 'Função salva.')} />
            <select aria-label={`Resposta de ${nomeDe(m)}`} value={m.resposta} disabled={!podeEditar} data-resposta={m.resposta} onChange={(ev) => tentar(() => alterar('escala_itens', m.id, { resposta: ev.target.value }))}>{Object.entries(RESPOSTAS).map(([k, r]) => <option key={k} value={k}>{r.nome}</option>)}</select>
            {podeEditar && <BotaoIcone icone="lixo" rotulo={`Tirar ${nomeDe(m)} da escala`} onClick={() => tentar(() => excluir('escala_itens', m.id), `${nomeDe(m)} saiu da escala.`)} />}
          </div>
        )}
      </Ordenavel>
      {podeEditar && <NovaPessoa pessoas={pessoas.filter((p) => !escalados.has(p.id))} primeiro={faltam.map((m) => m.integrante_id).filter(Boolean)} botao="Escalar" aoIncluir={(p) => tentar(() => criar('escala_itens', { ...p, escala_id: e.id, ordem: itens.length + 1 }))} />}
      <Extras>
        {podeEditar && faltam.length > 0 && <Botao onClick={() => tentar(() => criar('escala_itens', faltam.map((m, i) => ({ escala_id: e.id, integrante_id: m.integrante_id, nome: m.integrante_id ? '' : m.nome, funcao: m.funcao, ordem: itens.length + i + 1 }))), 'Equipe escalada.')}>Escalar a equipe inteira ({faltam.length})</Botao>}
        {itens.length > 0 && <Botao icone="copiar" onClick={() => copiar(textoDaEscala(e, itens.map((m) => ({ nome: nomeDe(m), funcao: m.funcao }))), 'Escala copiada.')}>Copiar para o WhatsApp</Botao>}
      </Extras>
    </Parte>
  );
}

// ---------------------------------------------------------------- páginas

export function ColocarNoMenu({ linha: p }: Props) {
  const podeMenu = usarAcesso().nivel('menu') === 2;
  const itens = usarTabela(podeMenu ? 'menu_itens' : null);
  const url = p.slug === 'inicio' ? '/' : `/${p.slug}`;
  const noMenu = itens?.find((i) => i.url === url && i.visivel);
  if (!podeMenu || !itens || noMenu || !p.publicado) return null;
  return (
    <Parte titulo="Menu" ajuda="Esta página ainda não aparece no menu do site.">
      <Extras><Botao icone="menu" onClick={() => tentar(() => criar('menu_itens', { rotulo: p.titulo, url, pai_id: null, visivel: true, nova_aba: false, ordem: Math.max(0, ...itens.filter((i) => !i.pai_id).map((i) => i.ordem)) + 1 }), 'Página no menu. Em Menu do site você muda a posição.')}>Colocar no menu</Botao></Extras>
    </Parte>
  );
}
