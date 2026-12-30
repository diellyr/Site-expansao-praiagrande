/** Gráficos do painel (Observabilidade e Saúde do banco). Todos têm a versão em tabela, que a tela liga com EmTabela. */
import { createContext, useContext, useLayoutEffect, useRef, useState, type FocusEvent, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';

export const EmTabela = createContext(false);

export const numero = (n: number) => n.toLocaleString('pt-BR');
export function porcento(parte: number, todo: number): string {
  const p = todo ? Math.min(100, (100 * parte) / todo) : 0;
  return p > 0 && p < 1 ? 'menos de 1%' : `${Math.round(p)}%`;
}

export const Quadro = ({ titulo, texto, largo, children }: { titulo: string; texto?: ReactNode; largo?: boolean; children: ReactNode }) => (
  <section className="quadro" data-largo={largo || undefined}><h2>{titulo}</h2>{texto && <p className="miudo">{texto}</p>}{children}</section>
);

// ---------------------------------------------------------------- partes comuns

const SETAS = 'Use as setas do teclado para percorrer.';

/** O ponto em destaque. O mouse e o dedo apontam; no teclado, as setas andam (para cima e para baixo, de `linha` em `linha`). */
function usarCursor(total: number, linha: number, entrada: number) {
  const [ponto, apontar] = useState<number | null>(null);
  return {
    ponto: ponto !== null && ponto < total ? ponto : null,
    apontar,
    area: {
      tabIndex: 0,
      onKeyDown: (e: KeyboardEvent) => {
        if (e.key === 'Escape') apontar(null);
        const passo = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -linha, ArrowDown: linha }[e.key];
        if (!passo) return;
        e.preventDefault();
        apontar((p) => (p === null ? entrada : p + passo >= 0 && p + passo < total ? p + passo : p));
      },
      onFocus: (e: FocusEvent) => { if (e.target.matches(':focus-visible')) apontar(entrada); },
      onBlur: () => apontar(null),
      onPointerLeave: (e: PointerEvent) => { if (e.pointerType === 'mouse') apontar(null); },
    },
  };
}

function usarLargura() {
  const caixa = useRef<HTMLDivElement>(null);
  const [largura, setLargura] = useState(0);
  useLayoutEffect(() => {
    const olho = new ResizeObserver(([e]) => setLargura(Math.round(e.contentRect.width)));
    olho.observe(caixa.current!);
    return () => olho.disconnect();
  }, []);
  return [caixa, largura] as const;
}

interface PropsDica { x: number; y: number; largura: number; acima?: boolean; titulo?: string; valores: { valor: string; nome: string; serie?: number }[] }

/** Os números do ponto em destaque, do lado que tem espaço. */
const Dica = ({ x, y, largura, acima, titulo, valores }: PropsDica) => (
  <div className="dica" data-acima={acima || undefined} style={{ top: y, ...(x > largura / 2 ? { right: largura - x + 12 } : { left: x + 12 }) }}>
    {titulo && <p>{titulo}</p>}
    {valores.map((v) => <p key={v.nome}>{v.serie !== undefined && <i data-serie={v.serie} />}<b>{v.valor}</b> {v.nome}</p>)}
  </div>
);

function Tabela({ rotulo, colunas, linhas }: { rotulo: string; colunas: string[]; linhas: string[][] }) {
  return (
    <div className="tabela" role="region" aria-label={rotulo} tabIndex={0}>
      <table>
        <thead><tr>{colunas.map((c) => <th key={c} scope="col">{c}</th>)}</tr></thead>
        <tbody>{linhas.map(([nome, ...valores]) => <tr key={nome}><th scope="row">{nome}</th>{valores.map((v, i) => <td key={colunas[i + 1]}>{v}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

// ---------------------------------------------------------------- linhas ao longo do tempo

/** `eixo` é o texto curto debaixo do gráfico; `nome`, o da dica e da tabela. */
export interface Ponto { x: number; eixo: string; nome: string; valores: number[] }
interface PropsLinhas { rotulo: string; pontos: Ponto[]; series: string[]; formatar?: (n: number) => string }

/** Números redondos, de zero até passar do maior valor. */
function marcas(maior: number): number[] {
  const alvo = Math.max(maior, 1) / 4;
  const base = 10 ** Math.floor(Math.log10(alvo));
  const passo = Math.max(1, [1, 2, 5, 10].map((m) => m * base).find((p) => p >= alvo)!);
  return Array.from({ length: Math.ceil(Math.max(maior, 1) / passo) + 1 }, (_, i) => i * passo);
}

export function Linhas(props: PropsLinhas) {
  const { rotulo, pontos, series, formatar = numero } = props;
  if (useContext(EmTabela)) return <Tabela rotulo={rotulo} colunas={['Quando', ...series]} linhas={[...pontos].reverse().map((p) => [p.nome, ...p.valores.map(formatar)])} />;
  return (
    <>
      {series.length > 1 && <ul className="legenda">{series.map((s, i) => <li key={s}><i data-serie={i} />{s}</li>)}</ul>}
      <Desenho {...props} />
    </>
  );
}

const ALTO = 240;
const CHAO = ALTO - 30;

function Desenho({ rotulo, pontos, series, formatar = numero }: PropsLinhas) {
  const [caixa, largura] = usarLargura();
  const { ponto, apontar, area } = usarCursor(pontos.length, 0, pontos.length - 1);
  const eixo = marcas(Math.max(...pontos.flatMap((p) => p.valores)));
  const y = (v: number) => CHAO - ((CHAO - 10) * v) / eixo.at(-1)!;
  const comeco = pontos[0];
  const fim = pontos.at(-1)!;
  // O nome fica também na ponta de cada linha, quando cabe e uma ponta não encosta na outra.
  const nomeia = largura >= 700 && series.length === 2 && Math.abs(y(fim.valores[0]) - y(fim.valores[1])) >= 18;
  const esquerda = 12 + 8 * Math.max(...eixo.map((v) => formatar(v).length));
  const direita = nomeia ? 124 : 24;
  const util = Math.max(0, largura - esquerda - direita);
  const x = (p: Ponto) => esquerda + util * (fim.x > comeco.x ? (p.x - comeco.x) / (fim.x - comeco.x) : 0.5);
  const cada = Math.ceil(pontos.length / Math.max(2, Math.floor(util / 62)));
  const caminho = (s: number) => pontos.map((p, i) => `${i ? 'L' : 'M'}${x(p).toFixed(1)} ${y(p.valores[s]).toFixed(1)}`).join('');
  const seguir = (e: PointerEvent) => {
    const onde = e.clientX - caixa.current!.getBoundingClientRect().left;
    apontar(pontos.reduce((perto, p, i) => (Math.abs(x(p) - onde) < Math.abs(x(pontos[perto]) - onde) ? i : perto), 0));
  };
  const aqui = ponto === null ? null : pontos[ponto];
  const comBola = pontos.length <= 8 ? pontos : [...new Set([aqui ?? fim, fim])];
  return (
    <div ref={caixa} className="tempo" role="group" aria-label={`${rotulo}. ${SETAS}`} style={{ height: ALTO }} onPointerMove={seguir} onPointerDown={seguir} {...area}>
      {largura > 0 && (
        <svg width={largura} height={ALTO} aria-hidden="true">
          {eixo.map((v) => <g key={v}><line x1={esquerda} x2={largura - direita} y1={y(v)} y2={y(v)} /><text x={esquerda - 10} y={y(v)} dy="0.32em" textAnchor="end">{formatar(v)}</text></g>)}
          {pontos.map((p, i) => (pontos.length - 1 - i) % cada === 0 && <text key={p.x} x={x(p)} y={ALTO - 7} textAnchor="middle">{p.eixo}</text>)}
          {aqui && <line className="mira" x1={x(aqui)} x2={x(aqui)} y1={10} y2={CHAO} />}
          <path className="area" data-serie={0} d={`${caminho(0)}L${x(fim)} ${CHAO}L${x(comeco)} ${CHAO}Z`} />
          {series.map((s, i) => <path key={s} className="traco" data-serie={i} d={caminho(i)} />)}
          {series.map((s, i) => comBola.map((p) => <circle key={`${s}${p.x}`} data-serie={i} cx={x(p)} cy={y(p.valores[i])} r="5" />))}
          {nomeia && series.map((s, i) => <text key={s} className="ponta" x={x(fim) + 12} y={y(fim.valores[i])} dy="0.32em">{s}</text>)}
        </svg>
      )}
      <div role="status">{aqui && <Dica x={x(aqui)} y={4} largura={largura} titulo={aqui.nome} valores={series.map((s, i) => ({ valor: formatar(aqui.valores[i]), nome: s.toLowerCase(), serie: i }))} />}</div>
    </div>
  );
}

// ---------------------------------------------------------------- barras

export interface Item { nome: string; valor: number }
interface PropsBarras {
  rotulo: string;
  itens: Item[];
  /** Do que cada item é uma parte, e como dizer isso: "das visitas". */
  todo: number;
  doTodo: string;
  /** O que está sendo contado: "visitas". */
  unidade: string;
  formatar?: (n: number) => string;
  /** Mostra a parte (42%) no lugar do número, com a barra inteira por trás. */
  parte?: boolean;
}

export function Barras(props: PropsBarras) {
  const { rotulo, itens, todo, unidade, formatar = numero } = props;
  const tabela = useContext(EmTabela);
  if (!itens.length) return <p className="miudo">Nada neste período.</p>;
  if (tabela) return <Tabela rotulo={rotulo} colunas={['Nome', unidade, '%']} linhas={itens.map((i) => [i.nome, formatar(i.valor), porcento(i.valor, todo)])} />;
  return <ListaDeBarras {...props} />;
}

function ListaDeBarras({ rotulo, itens, todo, doTodo, unidade, formatar = numero, parte }: PropsBarras) {
  const lista = useRef<HTMLUListElement>(null);
  const { ponto, apontar, area } = usarCursor(itens.length, 1, 0);
  const inteiro = parte ? todo : Math.max(...itens.map((i) => i.valor));
  const linha = ponto === null ? undefined : (lista.current?.children[ponto] as HTMLElement | undefined);
  return (
    <div className="barras" data-parte={parte || undefined} role="group" aria-label={`${rotulo}. ${SETAS}`} {...area}>
      <ul ref={lista}>
        {itens.map((i, n) => (
          <li key={i.nome} data-ativo={ponto === n || undefined} onPointerEnter={() => apontar(n)} onPointerDown={() => apontar(n)}>
            <span>{i.nome}</span><b>{parte ? porcento(i.valor, todo) : formatar(i.valor)}</b><i><s style={{ width: `${Math.min(100, (100 * i.valor) / (inteiro || 1))}%` }} /></i>
          </li>
        ))}
      </ul>
      <div role="status">
        {linha && <span className="so-leitor">{itens[ponto!].nome}: {parte ? porcento(itens[ponto!].valor, todo) : formatar(itens[ponto!].valor)}.</span>}
        {/* O nome e o número já estão na linha. A dica completa, sem cobrir os números das outras. */}
        {linha && <Dica acima x={linha.offsetWidth - 48} y={linha.offsetTop} largura={linha.offsetWidth} valores={[parte ? { valor: formatar(itens[ponto!].valor), nome: unidade } : { valor: porcento(itens[ponto!].valor, todo), nome: doTodo }]} />}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- mapa de calor da semana

const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

/** `d`: 1 é segunda e 7 é domingo. `h`: de 0 a 23. */
export interface Celula { d: number; h: number; n: number }

/** Soma as páginas vistas em sete linhas (de domingo a sábado) e em colunas de `passo` horas. */
function somar(celulas: Celula[], passo: number) {
  const colunas = 24 / passo;
  const valores = Array<number>(7 * colunas).fill(0);
  for (const { d, h, n } of celulas) valores[(d % 7) * colunas + Math.floor(h / passo)] += n;
  return { colunas, valores, maior: Math.max(...valores) };
}

const quando = (i: number, colunas: number) => {
  const passo = 24 / colunas;
  return `${DIAS[Math.floor(i / colunas)]}, das ${(i % colunas) * passo}h às ${(i % colunas) * passo + passo}h`;
};

export function MapaDaSemana({ celulas }: { celulas: Celula[] }) {
  const { colunas, valores, maior } = somar(celulas, 3);
  if (useContext(EmTabela)) return <Tabela rotulo="Páginas vistas por dia e horário" colunas={['Dia', ...Array.from({ length: colunas }, (_, i) => `${i * 3}h às ${i * 3 + 3}h`)]} linhas={DIAS.map((d, l) => [d, ...valores.slice(l * colunas, (l + 1) * colunas).map(numero)])} />;
  if (!maior) return <p className="miudo">Nada neste período.</p>;
  return <Mapa celulas={celulas} />;
}

function Mapa({ celulas }: { celulas: Celula[] }) {
  const [caixa, largura] = usarLargura();
  // No celular, cada quadrinho junta três horas para caber o dedo.
  const passo = largura < 620 ? 3 : 1;
  const { colunas, valores, maior } = somar(celulas, passo);
  const pico = valores.indexOf(maior);
  const { ponto, apontar, area } = usarCursor(valores.length, colunas, pico);
  const quadrinhos = useRef<HTMLDivElement>(null);
  const aqui = ponto === null ? undefined : (quadrinhos.current?.children[ponto] as HTMLElement | undefined);
  return (
    <>
      <p className="pico">Mais movimento: <b>{quando(pico, colunas)}</b></p>
      <div ref={caixa} className="semana" role="group" aria-label={`Páginas vistas por dia e horário. ${SETAS}`} {...area}>
        <div className="semana-dias" aria-hidden="true">{DIAS.map((d) => <span key={d}>{d.slice(0, 3)}</span>)}</div>
        <div ref={quadrinhos} className="semana-grade" style={{ gridTemplateColumns: `repeat(${colunas}, minmax(0, 1fr))` }}>
          {valores.map((n, i) => <i key={i} data-n={Math.ceil((5 * n) / maior)} data-ativo={ponto === i || undefined} onPointerEnter={() => apontar(i)} onPointerDown={() => apontar(i)} />)}
        </div>
        <div className="semana-horas" aria-hidden="true">{Array.from({ length: 8 }, (_, i) => <span key={i}>{i * 3}h</span>)}</div>
        <div role="status">{aqui && <Dica x={aqui.offsetLeft + aqui.offsetWidth / 2} y={aqui.offsetTop} largura={largura} titulo={quando(ponto!, colunas)} valores={[{ valor: numero(valores[ponto!]), nome: valores[ponto!] === 1 ? 'página vista' : 'páginas vistas' }]} />}</div>
      </div>
      <p className="tons" aria-hidden="true">menos {[0, 1, 2, 3, 4, 5].map((n) => <i key={n} data-n={n} />)} mais</p>
    </>
  );
}
