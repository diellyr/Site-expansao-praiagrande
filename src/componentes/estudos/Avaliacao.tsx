import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { calcular, type ConteudoAvaliacao, type Perfil, type PerguntaAvaliacao, type Resposta, type Respostas } from '../../dominio/avaliacao';
import './avaliacao.css';

interface Props { slug: string; titulo: string; conteudo: ConteudoAvaliacao }
interface Estado { passo: number; perfil: Perfil; respostas: Respostas }

const VAZIO: Estado = { passo: -1, perfil: {}, respostas: {} };

/** Passos: -1 abertura, 0 dados iniciais, 1 a N seções, N+1 resultado. */
export default function Avaliacao({ slug, titulo, conteudo: c }: Props) {
  const chave = `expansao-avaliacao-${slug}`;
  const [estado, setEstado] = useState<Estado>(VAZIO);
  const [faltando, setFaltando] = useState<Set<string>>(new Set());
  const topo = useRef<HTMLDivElement>(null);
  const { passo, perfil, respostas } = estado;
  const total = c.secoes.length;

  useEffect(() => {
    try {
      const lido = JSON.parse(sessionStorage.getItem(chave) ?? 'null') as Estado | null;
      if (lido && lido.passo >= 0) setEstado(lido);
    } catch { /* sem cópia */ }
  }, [chave]);

  const mudar = (novo: Partial<Estado>) => {
    const proximo = { ...estado, ...novo };
    setEstado(proximo);
    try { sessionStorage.setItem(chave, JSON.stringify(proximo)); } catch { /* segue sem guardar */ }
  };

  const ir = (n: number) => {
    setFaltando(new Set());
    mudar({ passo: n });
    requestAnimationFrame(() => {
      topo.current?.scrollIntoView({ block: 'start' });
      topo.current?.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true });
    });
  };

  const responder = (id: string, r: Resposta) => {
    mudar({ respostas: { ...respostas, [id]: r } });
    if (faltando.has(id)) setFaltando(new Set([...faltando].filter((x) => x !== id)));
  };
  const preencher = (id: string, v: string) => {
    mudar({ perfil: { ...perfil, [id]: v } });
    if (faltando.has(id)) setFaltando(new Set([...faltando].filter((x) => x !== id)));
  };

  const continuar = (e: { preventDefault(): void }) => {
    e.preventDefault();
    const faltam = passo === 0
      ? ['nome', 'idade', ...c.perfil.map((f) => f.id)].filter((id) => !perfil[id]?.trim())
      : c.secoes[passo - 1].perguntas.filter((q) => respostas[q.id] === undefined).map((q) => q.id);
    if (faltam.length) {
      setFaltando(new Set(faltam));
      requestAnimationFrame(() => {
        const alvo = document.getElementById(`q-${faltam[0]}`);
        alvo?.scrollIntoView({ block: 'center', behavior: 'smooth' });
        alvo?.querySelector<HTMLElement>('input')?.focus({ preventScroll: true });
      });
      return;
    }
    ir(passo + 1);
  };

  const recomecar = () => {
    try { sessionStorage.removeItem(chave); } catch { /* nada guardado */ }
    setEstado(VAZIO);
    topo.current?.scrollIntoView({ block: 'start' });
  };

  const secao = passo >= 1 && passo <= total ? c.secoes[passo - 1] : null;

  return (
    <div className="aval" ref={topo}>
      {passo >= 0 && passo <= total && (
        <ol className="aval-passos" aria-label="Seções">
          {c.secoes.map((s, i) => (
            <li key={s.numeral} className={i + 1 < passo ? 'feito' : i + 1 === passo ? 'aqui' : undefined} aria-current={i + 1 === passo ? 'step' : undefined}>
              {i + 1 < passo ? <button type="button" onClick={() => ir(i + 1)} aria-label={`Voltar para ${s.titulo}`}>{s.numeral}</button> : <span>{s.numeral}</span>}
            </li>
          ))}
        </ol>
      )}

      {passo === -1 && (
        <section className="aval-capa branco">
          <p className="aval-frase">{c.capa.frase}</p>
          <div>
            <p className="guia">{c.nota}</p>
            <p className="miudo">As suas respostas ficam só neste aparelho. Nada é enviado para a igreja.</p>
            <button type="button" className="botao" onClick={() => ir(0)}>Começar avaliação</button>
          </div>
        </section>
      )}

      {passo === 0 && (
        <form className="aval-tela branco" onSubmit={continuar} noValidate>
          <Lado numeral="§" titulo="Antes de começar" sub="Conte um pouco sobre o seu momento de vida." />
          <div className="aval-perguntas">
            <Caixa id="nome" falta={faltando.has('nome')} aviso="Escreva o seu nome">
              <label htmlFor="av-nome">Seu nome</label>
              <input id="av-nome" className="linha" value={perfil.nome ?? ''} maxLength={60} autoComplete="given-name" onChange={(e) => preencher('nome', e.target.value)} />
            </Caixa>
            <Caixa id="idade" falta={faltando.has('idade')} aviso="Diga a sua idade">
              <label htmlFor="av-idade">Sua idade</label>
              <input id="av-idade" className="linha curta" type="number" inputMode="numeric" min={10} max={99} value={perfil.idade ?? ''} onChange={(e) => preencher('idade', e.target.value)} />
            </Caixa>
            {c.perfil.map((f) => (
              <Caixa key={f.id} id={f.id} falta={faltando.has(f.id)}>
                {f.escala
                  ? <Escala nome={f.id} rotulo={f.rotulo} pontas={['Pouca', 'Muita']} valor={perfil[f.id] === undefined ? undefined : Number(perfil[f.id])} aoMudar={(v) => preencher(f.id, String(v))} />
                  : <Opcoes nome={f.id} rotulo={f.rotulo} opcoes={(f.opcoes ?? []).map((o) => [o, o])} valor={perfil[f.id]} aoMudar={(v) => preencher(f.id, v)} />}
              </Caixa>
            ))}
            <Rodape aoVoltar={() => ir(-1)} />
          </div>
        </form>
      )}

      {secao && (
        <form key={secao.numeral} className="aval-tela branco" onSubmit={continuar} noValidate>
          <Lado numeral={secao.numeral} titulo={secao.titulo} sub={secao.subtitulo} versiculo={secao.versiculo} referencia={secao.referencia} />
          <div className="aval-perguntas">
            {secao.intro && <p className="guia">{secao.intro}</p>}
            {secao.perguntas.map((q) => (
              <Caixa key={q.id} id={q.id} falta={faltando.has(q.id)}><Questao q={q} valor={respostas[q.id]} aoMudar={(r) => responder(q.id, r)} /></Caixa>
            ))}
            <p className="aval-lembrete">{secao.frase}</p>
            <Rodape aoVoltar={() => ir(passo - 1)} ultimo={passo === total} />
          </div>
        </form>
      )}

      {passo === total + 1 && <Final titulo={titulo} c={c} perfil={perfil} respostas={respostas} aoRefazer={recomecar} />}
    </div>
  );
}

function Lado({ numeral, titulo, sub, versiculo, referencia }: { numeral: string; titulo: string; sub: string; versiculo?: string; referencia?: string }) {
  return (
    <header className="aval-lado ouro">
      <div>
        <span className="numeral" aria-hidden="true">{numeral}</span>
        <h2 tabIndex={-1}>{titulo}</h2>
        <p>{sub}</p>
        {versiculo && <figure><blockquote>{versiculo}</blockquote><figcaption className="referencia">{referencia}</figcaption></figure>}
      </div>
    </header>
  );
}

function Rodape({ aoVoltar, ultimo }: { aoVoltar: () => void; ultimo?: boolean }) {
  return <div className="acoes"><button className="botao" type="submit">{ultimo ? 'Ver resultado' : 'Continuar'}</button><button type="button" className="aval-voltar" onClick={aoVoltar}>Voltar</button></div>;
}

function Caixa({ id, falta, aviso = 'Escolha uma resposta', children }: { id: string; falta: boolean; aviso?: string; children: ReactNode }) {
  return <div id={`q-${id}`} className={falta ? 'aval-q falta' : 'aval-q'}>{children}{falta && <p className="aviso" role="alert">{aviso}</p>}</div>;
}

function Questao({ q, valor, aoMudar }: { q: PerguntaAvaliacao; valor: Resposta | undefined; aoMudar: (r: Resposta) => void }) {
  if (q.tipo === 'escala') return <Escala nome={q.id} rotulo={q.texto} pontas={q.pontas ?? ['0', '5']} valor={valor as number | undefined} aoMudar={aoMudar} />;
  if (q.tipo === 'alerta') {
    return <Opcoes nome={q.id} rotulo={q.texto} opcoes={[['grave', 'Alerta grave: não aceito'], ['relevar', 'Depende, eu relevaria'], ['aceitar', 'Não vejo problema']]} valor={valor as string | undefined} aoMudar={(v) => aoMudar(v as Resposta)} />;
  }
  return <Opcoes nome={q.id} rotulo={q.texto} opcoes={[['1', 'Sim'], ['0', 'Não']]} valor={valor === undefined ? undefined : String(valor)} aoMudar={(v) => aoMudar(Number(v))} />;
}

function Opcoes({ nome, rotulo, opcoes, valor, aoMudar }: { nome: string; rotulo: string; opcoes: [string, string][]; valor: string | undefined; aoMudar: (v: string) => void }) {
  return (
    <fieldset>
      <legend>{rotulo}</legend>
      <div className="aval-opcoes">
        {opcoes.map(([v, r]) => <label key={v}><input type="radio" name={nome} value={v} checked={valor === v} onChange={() => aoMudar(v)} /><span>{r}</span></label>)}
      </div>
    </fieldset>
  );
}

function Escala({ nome, rotulo, pontas, valor, aoMudar }: { nome: string; rotulo: string; pontas: [string, string]; valor: number | undefined; aoMudar: (v: number) => void }) {
  return (
    <fieldset>
      <legend>{rotulo}</legend>
      <div className="aval-escala">
        {[0, 1, 2, 3, 4, 5].map((n) => (
          <label key={n} className={valor !== undefined && n <= valor ? 'cheio' : undefined}><input type="radio" name={nome} value={n} checked={valor === n} onChange={() => aoMudar(n)} /><span>{n}</span></label>
        ))}
      </div>
      <p className="aval-pontas" aria-hidden="true"><span>{pontas[0]}</span><span>{pontas[1]}</span></p>
    </fieldset>
  );
}

const COR = { verde: 'ouro', laranja: 'papel', vermelho: 'preto' } as const;

function Final({ titulo, c, perfil, respostas, aoRefazer }: { titulo: string; c: ConteudoAvaliacao; perfil: Perfil; respostas: Respostas; aoRefazer: () => void }) {
  const r = useMemo(() => calcular(c, respostas, perfil), [c, respostas, perfil]);
  const nome = (perfil.nome || 'Você').trim().split(/\s+/)[0];
  const marcas = c.resultados.filter((f) => f.minimo > 0);
  return (
    <div className="aval-final">
      <section className={`aval-nota ${COR[r.faixa.chave]}`}>
        <p className="so-impresso">{titulo}. {perfil.nome}, {perfil.idade} anos. {new Date().toLocaleDateString('pt-BR')}</p>
        <h2 tabIndex={-1}>{r.faixa.rotulo}</h2>
        <p className="aval-pontos"><b>{r.nota}</b> de 100</p>
        <div className="aval-regua" style={{ ['--nota' as string]: r.nota }}>
          <i />
          {marcas.map((f) => <span key={f.chave} style={{ left: `${f.minimo}%` }}>{f.minimo}</span>)}
        </div>
        <p className="aval-diagnostico">{r.faixa.diagnostico.replaceAll('{nome}', nome)}</p>
        {r.observacoes.map((o) => <p className="aval-obs" key={o}>{o}</p>)}
      </section>

      <section className="faixa branco aval-detalhe">
        <div>
          <h3>Área por área</h3>
          <ul className="aval-areas">
            {r.secoes.map((s) => (
              <li key={s.numeral} style={{ ['--parte' as string]: s.parte }}>
                <span>{s.titulo}</span><b>{Math.round(s.parte * 100)}%</b><i className={s.parte >= 0.8 ? 'forte' : s.parte < 0.6 ? 'fraca' : undefined} />
              </li>
            ))}
          </ul>
        </div>
        {r.alertas.length > 0 && (
          <div>
            <h3>Pontos de atenção sérios</h3>
            <p>Você indicou que relevaria ou não vê problema nestes comportamentos. Nenhum relacionamento saudável convive com eles:</p>
            <ul className="aval-lista">{r.alertas.map((a) => <li key={a.texto}>{a.aceito ? <strong>{a.texto}</strong> : a.texto}</li>)}</ul>
          </div>
        )}
        <div>
          <h3>Áreas fortes</h3>
          {r.fortes.length ? <ul className="aval-lista">{r.fortes.map((t) => <li key={t}>{t}</li>)}</ul> : <p>Nenhuma área atingiu 80% ainda, e tudo bem. Todo alicerce começa pequeno.</p>}
        </div>
        <div>
          <h3>Áreas para desenvolver</h3>
          {r.fracas.length ? <ul className="aval-lista">{r.fracas.map((t) => <li key={t}>{t}</li>)}</ul> : <p>Nenhuma área crítica identificada. Continue vigiando e crescendo.</p>}
        </div>
      </section>

      <section className="faixa papel aval-conselho">
        <h3>Conselho final</h3>
        <p className="aval-diagnostico">{r.faixa.conselho}</p>
        <div className="acoes">
          <button type="button" className="botao" onClick={() => print()}>Salvar em PDF</button>
          <a className="aval-voltar" href="/contato?assunto=conselheiros">Conversar com um conselheiro</a>
          <button type="button" className="aval-voltar" onClick={aoRefazer}>Refazer avaliação</button>
        </div>
      </section>

      {c.frases?.length > 0 && (
        <section className="faixa preto aval-frases">
          <h3>Para levar com você</h3>
          <ul>{c.frases.map((f) => <li key={f}>{f}</li>)}</ul>
        </section>
      )}
    </div>
  );
}
