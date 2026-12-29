import { useEffect, useMemo, useRef, useState } from 'react';
import type { Pergunta } from '../../dominio/tipos';
import {
  classificar, embaralhar, novaPartida, ordemDasOpcoes, passarVez, pontosDe, responder, type ConfigQuiz, type Partida,
} from '../../dominio/quiz';
import { falar, tocar } from '../../scripts/som';
import './quiz.css';

interface Props { slug: string; config: ConfigQuiz; perguntas: Pergunta[] }

const LETRAS = ['A', 'B', 'C', 'D', 'E'];
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

export default function Quiz({ slug, config, perguntas }: Props) {
  const chave = `expansao-jogo-${slug}`;
  const [partida, setPartida] = useState<Partida | null>(null);
  const [guardada, setGuardada] = useState<Partida | null>(null);
  const [aberta, setAberta] = useState<string | null>(null);
  const [som, setSom] = useState(config.som);
  const raiz = useRef<HTMLDivElement>(null);
  const porId = useMemo(() => new Map(perguntas.map((p) => [p.id, p])), [perguntas]);

  useEffect(() => {
    try {
      const lida = JSON.parse(localStorage.getItem(chave) ?? 'null') as Partida | null;
      if (lida && !lida.fim && Object.keys(lida.jogadas).length) setGuardada(lida);
    } catch { /* partida antiga ilegível: ignora */ }
  }, [chave]);

  const mudar = (p: Partida | null) => {
    setPartida(p);
    try {
      if (p && !p.fim) localStorage.setItem(chave, JSON.stringify(p));
      else localStorage.removeItem(chave);
    } catch { /* navegação privada: joga sem guardar */ }
  };

  const abrir = (id: string | null) => {
    setAberta(id);
    raiz.current?.scrollIntoView({ block: 'start' });
    raiz.current?.scrollTo({ top: 0 });
  };

  const comecar = (p: Partida) => {
    mudar(p);
    setGuardada(null);
    abrir(p.modo === 'solo' ? p.fila.find((id) => !p.jogadas[id]) ?? null : null);
  };

  const escolher = (p: Pergunta, escolha: number | null) => {
    if (!partida || partida.jogadas[p.id]) return;
    const nova = responder(partida, p, escolha);
    mudar(nova);
    if (som) {
      const certa = nova.jogadas[p.id].acertou;
      tocar(certa ? 'certo' : 'errado');
      falar(certa ? 'Certa resposta!' : 'Você errou, que pena.');
    }
  };

  const avancar = () => {
    if (!partida) return;
    const nova = passarVez(partida, perguntas.length);
    if (nova.fim && som) tocar('fim');
    mudar(nova);
    abrir(nova.modo === 'solo' && !nova.fim ? nova.fila.find((id) => !nova.jogadas[id]) ?? null : null);
  };

  const encerrar = () => {
    if (!partida) return;
    if (som) tocar('fim');
    mudar({ ...partida, fim: true });
    abrir(null);
  };

  const telaCheia = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void raiz.current?.requestFullscreen?.();
  };

  const pergunta = aberta ? porId.get(aberta) : undefined;

  return (
    <div className="jogo preto" ref={raiz}>
      <div className="jogo-barra">
        <strong>{config.jogo}</strong>
        <div>
          <button type="button" onClick={() => setSom(!som)} aria-pressed={som}>{som ? 'Som ligado' : 'Som desligado'}</button>
          {typeof document !== 'undefined' && document.fullscreenEnabled && <button type="button" className="tela" onClick={telaCheia}>Tela cheia</button>}
          {partida && !partida.fim && !pergunta && <button type="button" onClick={encerrar}>Encerrar</button>}
        </div>
      </div>

      {!partida && <Preparar config={config} perguntas={perguntas} guardada={guardada} aoComecar={comecar} />}
      {partida && !partida.fim && pergunta && (
        <Tela key={pergunta.id} pergunta={pergunta} partida={partida} config={config} som={som} aoEscolher={(e) => escolher(pergunta, e)} aoAvancar={avancar} aoFechar={() => abrir(null)} />
      )}
      {partida && !partida.fim && !pergunta && <Tabuleiro partida={partida} perguntas={perguntas} config={config} aoAbrir={abrir} />}
      {partida?.fim && <Resultado partida={partida} perguntas={perguntas} config={config} aoRecomecar={() => mudar(null)} />}
    </div>
  );
}

function Preparar({ config, perguntas, guardada, aoComecar }: { config: ConfigQuiz; perguntas: Pergunta[]; guardada: Partida | null; aoComecar: (p: Partida) => void }) {
  const [modo, setModo] = useState<'times' | 'solo'>('times');
  const [times, setTimes] = useState(() => config.times.slice(0, 3));
  const [tempo, setTempo] = useState(config.tempo);
  const [nivel, setNivel] = useState<'todas' | 'facil' | 'dificil'>('todas');
  const [quantas, setQuantas] = useState(10);
  const disponiveis = perguntas.filter((p) => nivel === 'todas' || p.nivel === nivel);
  const maximo = Math.max(config.times.length, 7);

  const enviar = (e: { preventDefault(): void }) => {
    e.preventDefault();
    const semente = Date.now();
    if (modo === 'solo') {
      const fila = embaralhar(disponiveis, semente).slice(0, quantas).map((p) => p.id);
      aoComecar(novaPartida({ modo, times: ['Você'], tempo, fila }, semente));
    } else {
      aoComecar(novaPartida({ modo, times: times.map((t, i) => t.trim() || `Time ${i + 1}`), tempo }, semente));
    }
  };

  return (
    <form className="jogo-preparar" onSubmit={enviar}>
      {guardada && (
        <div className="jogo-guardada ouro">
          <p><strong>Há uma partida em andamento</strong>, com {plural(Object.keys(guardada.jogadas).length, 'pergunta respondida', 'perguntas respondidas')}.</p>
          <button type="button" className="botao" onClick={() => aoComecar(guardada)}>Continuar a partida</button>
        </div>
      )}
      <h2>Como vocês vão jogar?</h2>
      <Escolha rotulo="Modo" valor={modo} aoMudar={(v) => setModo(v as 'times' | 'solo')} opcoes={[['times', 'Em times'], ['solo', 'Sozinho']]} />

      {modo === 'times' ? (
        <fieldset>
          <legend>Times</legend>
          <ul className="jogo-times-edicao">
            {times.map((t, i) => (
              <li key={i}>
                <input aria-label={`Nome do time ${i + 1}`} value={t} maxLength={24} onChange={(e) => setTimes(times.map((x, n) => (n === i ? e.target.value : x)))} onFocus={(e) => e.target.select()} />
                {times.length > 2 && <button type="button" onClick={() => setTimes(times.filter((_, n) => n !== i))} aria-label={`Tirar ${t || `time ${i + 1}`}`}>Tirar</button>}
              </li>
            ))}
            {times.length < maximo && <li><button type="button" className="mais" onClick={() => setTimes([...times, config.times[times.length] ?? `Time ${times.length + 1}`])}>Adicionar time</button></li>}
          </ul>
        </fieldset>
      ) : (
        <>
          <Escolha rotulo="Nível" valor={nivel} aoMudar={(v) => setNivel(v as typeof nivel)} opcoes={[['todas', 'Todas'], ['facil', 'Fáceis'], ['dificil', 'Difíceis']]} />
          <Escolha rotulo="Quantas perguntas" valor={String(quantas)} aoMudar={(v) => setQuantas(Number(v))} opcoes={[['10', '10'], ['25', '25'], [String(perguntas.length), 'Todas']]} />
        </>
      )}
      <Escolha rotulo="Tempo por pergunta" valor={String(tempo)} aoMudar={(v) => setTempo(Number(v))} opcoes={[['15', '15 s'], ['30', '30 s'], ['60', '60 s'], ['0', 'Sem limite']]} />
      <button className="botao" type="submit">Começar o jogo</button>
    </form>
  );
}

function Escolha({ rotulo, valor, opcoes, aoMudar }: { rotulo: string; valor: string; opcoes: [string, string][]; aoMudar: (v: string) => void }) {
  return (
    <fieldset>
      <legend>{rotulo}</legend>
      <div className="filtro">
        {opcoes.map(([v, nome]) => <button key={v} type="button" aria-pressed={v === valor} onClick={() => aoMudar(v)}>{nome}</button>)}
      </div>
    </fieldset>
  );
}

function Placar({ partida, perguntas, config }: { partida: Partida; perguntas: Pergunta[]; config: ConfigQuiz }) {
  const linhas = useMemo(() => classificar(partida, perguntas, config).sort((a, b) => a.time - b.time), [partida, perguntas, config]);
  return (
    <ol className="jogo-placar">
      {linhas.map((l) => (
        <li key={l.time} className={l.time === partida.vez ? 'vez' : undefined}>
          <span>{l.nome}{l.time === partida.vez && <span className="so-leitor"> (é a vez)</span>}</span>
          <b>{l.pontos}</b>
        </li>
      ))}
    </ol>
  );
}

function Tabuleiro({ partida, perguntas, config, aoAbrir }: { partida: Partida; perguntas: Pergunta[]; config: ConfigQuiz; aoAbrir: (id: string) => void }) {
  const restam = perguntas.length - Object.keys(partida.jogadas).length;
  const sortear = () => {
    const livres = perguntas.filter((p) => !partida.jogadas[p.id]);
    aoAbrir(livres[Math.floor(Math.random() * livres.length)].id);
  };
  return (
    <div className="jogo-mesa">
      <Placar partida={partida} perguntas={perguntas} config={config} />
      <div className="jogo-vez">
        <h2 aria-live="polite"><span>{partida.times[partida.vez]}</span>, escolha um número</h2>
        <p>Rodada {partida.rodada}, {plural(restam, 'pergunta livre', 'perguntas livres')}</p>
        <button type="button" onClick={sortear}>Sortear um número</button>
      </div>
      <ul className="jogo-numeros">
        {perguntas.map((p) => {
          const j = partida.jogadas[p.id];
          const estado = j ? (j.acertou ? 'certa' : 'errada') : p.nivel;
          return (
            <li key={p.id}>
              <button type="button" className={estado} onClick={() => aoAbrir(p.id)} aria-label={j ? `Pergunta ${p.numero}, ${partida.times[j.time]} ${j.acertou ? 'acertou' : 'errou'}. Rever` : `Pergunta ${p.numero}, ${pontosDe(p, config)} pontos`}>{p.numero}</button>
            </li>
          );
        })}
      </ul>
      <p className="jogo-legenda"><span className="facil">Fácil, {config.pontos_facil} pontos</span><span className="dificil">Difícil, {config.pontos_dificil} pontos</span><span className="certa">Já respondida</span></p>
    </div>
  );
}

interface PropsTela { pergunta: Pergunta; partida: Partida; config: ConfigQuiz; som: boolean; aoEscolher: (e: number | null) => void; aoAvancar: () => void; aoFechar: () => void }

function Tela({ pergunta: p, partida, config, som, aoEscolher, aoAvancar, aoFechar }: PropsTela) {
  const jogada = partida.jogadas[p.id];
  const [revendo] = useState(Boolean(jogada));
  const [resta, setResta] = useState(partida.tempo);
  const ordem = useMemo(() => ordemDasOpcoes(p, partida.semente), [p, partida.semente]);
  const titulo = useRef<HTMLHeadingElement>(null);
  const seguir = useRef<HTMLButtonElement>(null);
  const escolherAgora = useRef(aoEscolher);
  escolherAgora.current = aoEscolher;

  useEffect(() => { titulo.current?.focus({ preventScroll: true }); }, []);
  useEffect(() => { if (jogada && !revendo) seguir.current?.focus({ preventScroll: true }); }, [jogada, revendo]);

  useEffect(() => {
    if (jogada || !partida.tempo) return;
    const fim = performance.now() + partida.tempo * 1000;
    let ultimo = partida.tempo;
    const relogio = setInterval(() => {
      const falta = Math.max(0, (fim - performance.now()) / 1000);
      const inteiro = Math.ceil(falta);
      if (inteiro !== ultimo) {
        ultimo = inteiro;
        setResta(inteiro);
        if (som && inteiro > 0 && inteiro <= 5) tocar('tique');
      }
      if (falta <= 0) { clearInterval(relogio); escolherAgora.current(null); }
    }, 100);
    return () => clearInterval(relogio);
  }, [jogada, partida.tempo, som]);

  useEffect(() => {
    if (jogada) return;
    const tecla = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const i = LETRAS.indexOf(e.key.toUpperCase());
      const n = i >= 0 ? i : Number(e.key) - 1;
      if (ordem[n] !== undefined) { e.preventDefault(); escolherAgora.current(ordem[n]); }
    };
    addEventListener('keydown', tecla);
    return () => removeEventListener('keydown', tecla);
  }, [jogada, ordem]);

  const total = partida.modo === 'solo' ? partida.fila.length : 0;
  const posicao = total ? partida.fila.indexOf(p.id) + 1 : 0;

  return (
    <div className="jogo-tela">
      {partida.tempo > 0 && !jogada && <div className="jogo-tempo" style={{ animationDuration: `${partida.tempo}s` }} aria-hidden="true" />}
      <div className="jogo-cima">
        <p><b>{total ? `${posicao} de ${total}` : `Pergunta ${p.numero}`}</b><span>{p.nivel === 'dificil' ? 'Difícil' : 'Fácil'}, {pontosDe(p, config)} pontos</span>{!total && <span>{partida.times[jogada?.time ?? partida.vez]}</span>}</p>
        {partida.tempo > 0 && !jogada && <output className={resta <= 5 ? 'acaba' : undefined} aria-hidden="true">{resta}</output>}
      </div>
      <div className="jogo-pergunta">
        {p.contexto && <p>{p.contexto}</p>}
        <h2 ref={titulo} tabIndex={-1}>{p.pergunta}</h2>
      </div>
      <ol className="jogo-opcoes">
        {ordem.map((indice, i) => {
          const estado = !jogada ? '' : indice === p.correta ? 'certa' : indice === jogada.escolha ? 'errada' : 'apagada';
          return (
            <li key={indice}>
              <button type="button" className={estado} disabled={Boolean(jogada)} onClick={() => aoEscolher(indice)}>
                <b>{LETRAS[i]}</b><span>{p.opcoes[indice]}</span>
                {estado === 'errada' && <small>Sua resposta</small>}
              </button>
            </li>
          );
        })}
      </ol>
      <div className="jogo-retorno" aria-live="polite">
        {jogada && (
          <>
            <div>
              <h3>{jogada.acertou ? 'Certa resposta!' : jogada.escolha === null ? 'O tempo acabou.' : 'Não foi dessa vez.'}{jogada.acertou && !revendo && <em> +{pontosDe(p, config)}</em>}</h3>
              {p.referencia && <p>{p.referencia}</p>}
            </div>
            {revendo
              ? <button type="button" className="botao" onClick={aoFechar}>Voltar ao tabuleiro</button>
              : <button type="button" className="botao" ref={seguir} onClick={aoAvancar}>{total ? (posicao === total ? 'Ver resultado' : 'Próxima pergunta') : 'Passar a vez'}</button>}
          </>
        )}
      </div>
    </div>
  );
}

function Resultado({ partida, perguntas, config, aoRecomecar }: { partida: Partida; perguntas: Pergunta[]; config: ConfigQuiz; aoRecomecar: () => void }) {
  const linhas = classificar(partida, perguntas, config);
  const maior = Math.max(1, ...linhas.map((l) => l.pontos));
  const solo = partida.modo === 'solo';
  const reler = solo ? perguntas.filter((p) => partida.jogadas[p.id] && !partida.jogadas[p.id].acertou) : [];
  const primeiros = linhas.filter((l) => l.lugar === 1 && l.pontos > 0);
  const voce = linhas[0];
  return (
    <div className="jogo-fim">
      {solo ? (
        <>
          <h2>{voce.acertos} de {voce.respostas}</h2>
          <p className="guia">{voce.acertos === voce.respostas ? 'Você acertou tudo. Que tal ensinar alguém agora?' : reler.length ? 'Vale abrir a Bíblia e reler os trechos que ficaram para trás.' : ''} Você fez {plural(voce.pontos, 'ponto', 'pontos')}.</p>
        </>
      ) : (
        <>
          <h2>{primeiros.length ? primeiros.map((l) => l.nome).join(' e ') : 'Fim de jogo'}</h2>
          <p className="guia">{primeiros.length === 0 ? 'Ninguém pontuou desta vez.' : `${primeiros.length > 1 ? 'Empate no primeiro lugar' : 'Primeiro lugar'}, com ${plural(primeiros[0].pontos, 'ponto', 'pontos')}.`}</p>
        </>
      )}
      {!solo && (
        <ol className="jogo-podio">
          {linhas.map((l) => (
            <li key={l.time} style={{ ['--parte' as string]: l.pontos / maior }} className={l.lugar === 1 && l.pontos ? 'primeiro' : undefined}>
              <span className="lugar">{l.pontos ? `${l.lugar}º` : ''}</span>
              <span className="barra"><b>{l.nome}</b></span>
              <span className="pontos">{l.pontos}<small> {plural(l.acertos, 'acerto', 'acertos')}</small></span>
            </li>
          ))}
        </ol>
      )}
      {reler.length > 0 && (
        <ul className="jogo-reler">
          {reler.map((p) => <li key={p.id}><b>{p.referencia || `Pergunta ${p.numero}`}</b><span>{p.pergunta} <strong>{p.opcoes[p.correta]}</strong></span></li>)}
        </ul>
      )}
      <button type="button" className="botao" onClick={aoRecomecar}>Jogar de novo</button>
    </div>
  );
}
