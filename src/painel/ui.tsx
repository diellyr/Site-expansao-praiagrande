import { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type ButtonHTMLAttributes, type ReactNode, type SyntheticEvent } from 'react';
import { createPortal } from 'react-dom';
import { Elo } from './rota';
import type { ErroDeDados } from './dados';

// ---------------------------------------------------------------- ícones

const TRACOS: Record<string, string> = {
  mais: 'M10 3v14M3 10h14',
  fechar: 'M4 4l12 12M16 4L4 16',
  certo: 'M3 10.5l4.5 4.5L17 5.5',
  busca: 'M8.5 3a5.5 5.5 0 100 11 5.5 5.5 0 000-11zM12.6 12.6L17 17',
  subir: 'M4 12l6-6 6 6',
  descer: 'M4 8l6 6 6-6',
  voltar: 'M12 4l-6 6 6 6',
  seguir: 'M3.5 10h13M11 4.5l5.5 5.5-5.5 5.5',
  abrir: 'M8 4H4v12h12v-4M11 3h6v6M17 3l-8 8',
  lixo: 'M3 5.5h14M8 5.5V3h4v2.5M5 5.5l1 11.5h8l1-11.5M8.2 8.5v5.5M11.8 8.5v5.5',
  lapis: 'M3 17l1-4L14 3l3 3L7 16zM12 5l3 3',
  foto: 'M2.5 4h15v12h-15zM2.5 13.5l4-4 3.5 3.5 3-3 4.5 4.5M13.2 7.4h.1',
  menu: 'M2 4.5h16M2 10h11M2 15.5h16',
  copiar: 'M7 7V3h10v10h-4M3 7h10v10H3z',
  baixar: 'M10 3v10M5.5 9l4.5 4.5L14.5 9M3 17h14',
  desfazer: 'M7 4L3 8l4 4M3 8h9a4.5 4.5 0 010 9H8',
  cadeado: 'M4 9h12v8H4zM6.5 9V6a3.5 3.5 0 017 0v3',
  fixar: 'M10 2l6 6-3 1-2.5 4.5-6-6L9 5zM6.8 12.2L3 17',
  responder: 'M8 4L3 9l5 5M3 9h8a6 6 0 016 6v1',
};

export function Icone({ nome, rotulo }: { nome: keyof typeof TRACOS | string; rotulo?: string }) {
  return (
    <svg className="icone" viewBox="0 0 20 20" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" role={rotulo ? 'img' : undefined} aria-label={rotulo} aria-hidden={rotulo ? undefined : true}>
      <path d={TRACOS[nome]} />
    </svg>
  );
}
/** Pontinhos para segurar e arrastar. */
const Alca = () => (
  <svg className="icone" viewBox="0 0 20 20" width="20" height="20" fill="currentColor" aria-hidden="true">
    {[5, 10, 15].flatMap((y) => [7, 13].map((x) => <circle key={`${x}-${y}`} cx={x} cy={y} r="1.6" />))}
  </svg>
);
export const Seta = () => <svg className="seta" viewBox="0 0 156 173" fill="currentColor" aria-hidden="true"><path d="M0 0h69l87 86.5L69 173H0l86.5-86.5z" /></svg>;

// ---------------------------------------------------------------- botões

type Estilo = 'forte' | 'linha' | 'texto' | 'perigo';
interface PropsBotao extends ButtonHTMLAttributes<HTMLButtonElement> { estilo?: Estilo; icone?: string; ocupado?: boolean; para?: string }

const classeDoBotao = (estilo: Estilo, extra = '') => `${estilo === 'forte' ? 'botao' : `b b-${estilo}`} ${extra}`.trim();

export function Botao({ estilo = 'linha', icone, ocupado, para, children, className, disabled, ...resto }: PropsBotao) {
  const dentro = <>{icone && <Icone nome={icone} />}<span>{children}</span></>;
  if (para !== undefined) return <Elo para={para} className={classeDoBotao(estilo, className)}>{dentro}</Elo>;
  return <button type="button" {...resto} className={classeDoBotao(estilo, className)} disabled={disabled || ocupado} aria-busy={ocupado || undefined}>{dentro}</button>;
}

/** Botão só com ícone: o rótulo aparece para leitores de tela e ao passar o mouse. */
export function BotaoIcone({ icone, rotulo, className = '', ...resto }: ButtonHTMLAttributes<HTMLButtonElement> & { icone: string; rotulo: string }) {
  return <button type="button" {...resto} className={`bi ${className}`} aria-label={rotulo} title={rotulo}><Icone nome={icone} /></button>;
}

// ---------------------------------------------------------------- janelas

let janelas = 0;
const parar = (e: SyntheticEvent) => e.stopPropagation();

/**
 * Janela por cima da tela. Vai para o fim da página para não herdar o visual do campo que a abriu
 * nem enviar o formulário dele, e segura os arquivos soltos nela.
 */
export function Dialogo({ titulo, aoFechar, children, largo = false, pe }: { titulo: string; aoFechar: () => void; children: ReactNode; largo?: boolean; pe?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = ref.current!;
    if (!d.open) d.showModal();
    janelas += 1;
    const raiz = document.documentElement;
    if (janelas === 1) raiz.style.setProperty('--rolagem', `${innerWidth - raiz.clientWidth}px`);
    raiz.classList.add('com-janela');
    return () => {
      janelas -= 1;
      if (!janelas) raiz.classList.remove('com-janela');
    };
  }, []);
  return createPortal(
    <dialog
      ref={ref}
      className={`janela ${largo ? 'larga' : ''}`}
      aria-labelledby={id}
      onCancel={(e) => { if (e.target !== ref.current) return; e.preventDefault(); aoFechar(); }}
      onMouseDown={(e) => { if (e.target === ref.current) aoFechar(); }}
      onDragOver={parar}
      onDragLeave={parar}
      onDrop={parar}
      onSubmit={parar}
    >
      <div className="janela-dentro">
        <header><h2 id={id}>{titulo}</h2><BotaoIcone icone="fechar" rotulo="Fechar" onClick={aoFechar} /></header>
        <div className="janela-corpo">{children}</div>
        {pe && <footer>{pe}</footer>}
      </div>
    </dialog>,
    document.body,
  );
}

interface Pergunta { titulo: string; texto?: string; sim: string; nao?: string; perigo?: boolean }
let pergunta: (Pergunta & { responder: (r: boolean) => void }) | null = null;
const ouvintesPergunta = new Set<() => void>();
const definirPergunta = (p: typeof pergunta) => { pergunta = p; ouvintesPergunta.forEach((f) => f()); };

/** Pergunta antes de uma ação importante. Resolve com true quando a pessoa confirma. */
export function confirmar(p: Pergunta): Promise<boolean> {
  return new Promise((resolver) => definirPergunta({ ...p, responder: (r) => { definirPergunta(null); resolver(r); } }));
}

export function Confirmacao() {
  const p = useSyncExternalStore((f) => { ouvintesPergunta.add(f); return () => { ouvintesPergunta.delete(f); }; }, () => pergunta);
  if (!p) return null;
  return (
    <Dialogo
      titulo={p.titulo}
      aoFechar={() => p.responder(false)}
      pe={<><button type="button" className={classeDoBotao(p.perigo ? 'perigo' : 'forte')} onClick={() => p.responder(true)} autoFocus>{p.sim}</button><Botao estilo="texto" onClick={() => p.responder(false)}>{p.nao ?? 'Cancelar'}</Botao></>}
    >
      {p.texto && <p>{p.texto}</p>}
    </Dialogo>
  );
}

// ---------------------------------------------------------------- avisos rápidos

interface Recado { id: number; texto: string; erro?: boolean; acao?: { rotulo: string; fazer: () => void } }
let recados: Recado[] = [];
const ouvintesRecado = new Set<() => void>();
const definirRecados = (r: Recado[]) => { recados = r; ouvintesRecado.forEach((f) => f()); };
let proximoRecado = 1;

export function avisar(texto: string, { erro = false, acao }: Pick<Recado, 'erro' | 'acao'> = {}) {
  const id = proximoRecado++;
  definirRecados([...recados.slice(-2), { id, texto, erro, acao }]);
  setTimeout(() => definirRecados(recados.filter((r) => r.id !== id)), erro || acao ? 9000 : 4500);
}
export const avisarErro = (e: unknown) => avisar((e as Error).message || 'Não consegui concluir agora.', { erro: true });

export function Recados() {
  const lista = useSyncExternalStore((f) => { ouvintesRecado.add(f); return () => { ouvintesRecado.delete(f); }; }, () => recados);
  const ref = useRef<HTMLDivElement>(null);
  const ultimo = lista.at(-1)?.id;
  // Reabre a camada a cada recado novo, para ele aparecer também por cima de uma janela aberta.
  useLayoutEffect(() => {
    const camada = ref.current;
    if (!camada?.showPopover) return;
    if (camada.matches(':popover-open')) camada.hidePopover();
    if (ultimo) camada.showPopover();
  }, [ultimo]);
  return (
    <div ref={ref} className="recados" popover="manual" role="status" aria-live="polite">
      {lista.map((r) => (
        <div key={r.id} className="recado" data-erro={r.erro || undefined}>
          <span>{r.texto}</span>
          {r.acao && <button type="button" onClick={() => { r.acao!.fazer(); definirRecados(recados.filter((x) => x.id !== r.id)); }}>{r.acao.rotulo}</button>}
          <BotaoIcone icone="fechar" rotulo="Fechar aviso" onClick={() => definirRecados(recados.filter((x) => x.id !== r.id))} />
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------- partes das telas

export function Cabecalho({ titulo, texto, voltar, children }: { titulo: string; texto?: ReactNode; voltar?: { para: string; rotulo: string }; children?: ReactNode }) {
  useEffect(() => { document.title = `${titulo} | Painel da Expansão`; }, [titulo]);
  return (
    <header className="cabecalho">
      {voltar && <Elo para={voltar.para} className="voltar"><Icone nome="voltar" />{voltar.rotulo}</Elo>}
      <div className="cabecalho-linha">
        <h1>{titulo}</h1>
        {children && <div className="cabecalho-acoes">{children}</div>}
      </div>
      {texto && <p className="cabecalho-texto">{texto}</p>}
    </header>
  );
}

export const Marca = ({ children, tom }: { children: ReactNode; tom?: 'ouro' | 'preto' | 'vermelho' }) => <span className="marca" data-tom={tom}>{children}</span>;

export function Vazio({ titulo, children }: { titulo: string; children?: ReactNode }) {
  return <div className="nada"><h2>{titulo}</h2>{children}</div>;
}

export const Carregando = ({ linhas = 5 }: { linhas?: number }) => (
  <div className="esperando" role="status" aria-label="Carregando">{Array.from({ length: linhas }, (_, i) => <i key={i} style={{ '--i': i } as React.CSSProperties} />)}</div>
);

export function Falha({ erro, tentar }: { erro: ErroDeDados; tentar?: () => void }) {
  return <Vazio titulo="Não consegui abrir"><p>{erro.message}</p>{tentar && <Botao onClick={tentar}>Tentar de novo</Botao>}</Vazio>;
}

export function Filtros<T extends string>({ opcoes, valor, aoMudar, rotulo }: { opcoes: { chave: T; nome: string; total?: number }[]; valor: T; aoMudar: (v: T) => void; rotulo: string }) {
  return (
    <div className="filtro" role="group" aria-label={rotulo}>
      {opcoes.map((o) => (
        <button key={o.chave} type="button" aria-pressed={o.chave === valor} onClick={() => aoMudar(o.chave)}>{o.nome}{o.total !== undefined && <small>{o.total}</small>}</button>
      ))}
    </div>
  );
}

export function Busca({ valor, aoMudar, rotulo }: { valor: string; aoMudar: (v: string) => void; rotulo: string }) {
  return <label className="busca"><Icone nome="busca" /><input type="search" value={valor} onChange={(e) => aoMudar(e.target.value)} placeholder={rotulo} aria-label={rotulo} /></label>;
}

const semAcento = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/** Procura todas as palavras digitadas, sem ligar para acentos e maiúsculas. */
export function combina(texto: string, procura: string): boolean {
  const onde = semAcento(texto);
  return semAcento(procura).split(/\s+/).filter(Boolean).every((p) => onde.includes(p));
}

// ---------------------------------------------------------------- listas que mudam de ordem

interface PropsOrdenavel<T> {
  itens: T[];
  /** Chamada a cada troca de posição, para a tela acompanhar. */
  aoMudar: (itens: T[]) => void;
  /** Chamada uma vez, quando a pessoa solta o item. */
  aoSoltar?: (itens: T[]) => void;
  children: (item: T, indice: number) => ReactNode;
  className?: string;
  grade?: boolean;
  nome?: (item: T) => string;
  chave?: (item: T, indice: number) => string;
}

/** Lista com alça para arrastar (mouse ou dedo) e setas do teclado para quem não arrasta. */
export function Ordenavel<T>({ itens, aoMudar, aoSoltar, children, className = '', grade = false, nome, chave = (i) => (i as { id: string }).id }: PropsOrdenavel<T>) {
  const lista = useRef<HTMLUListElement>(null);
  const [movendo, setMovendo] = useState<string | null>(null);
  const atual = useRef(itens);
  atual.current = itens;

  const mover = (de: number, para: number) => {
    if (para < 0 || para >= atual.current.length || de === para) return false;
    const novos = [...atual.current];
    novos.splice(para, 0, ...novos.splice(de, 1));
    atual.current = novos;
    aoMudar(novos);
    return true;
  };

  const segurar = (e: React.PointerEvent<HTMLButtonElement>, k: string) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const alca = e.currentTarget;
    alca.focus();
    alca.setPointerCapture(e.pointerId);
    setMovendo(k);
    let mudou = false;
    const arrastar = (ev: PointerEvent) => {
      const borda = 70;
      if (ev.clientY < borda) scrollBy(0, -14); else if (ev.clientY > innerHeight - borda) scrollBy(0, 14);
      const filhos = [...lista.current!.children] as HTMLElement[];
      const de = atual.current.findIndex((x, i) => chave(x, i) === k);
      const para = filhos.findIndex((f) => {
        const r = f.getBoundingClientRect();
        return ev.clientY >= r.top && ev.clientY <= r.bottom && (!grade || (ev.clientX >= r.left && ev.clientX <= r.right));
      });
      if (para < 0 || para === de) return;
      const r = filhos[para].getBoundingClientRect();
      const passou = grade || (para > de ? ev.clientY > r.top + r.height * 0.4 : ev.clientY < r.bottom - r.height * 0.4);
      if (passou && mover(de, para)) mudou = true;
    };
    const soltar = () => {
      alca.removeEventListener('pointermove', arrastar);
      alca.removeEventListener('pointerup', soltar);
      alca.removeEventListener('pointercancel', soltar);
      setMovendo(null);
      if (mudou) aoSoltar?.(atual.current);
    };
    alca.addEventListener('pointermove', arrastar);
    alca.addEventListener('pointerup', soltar);
    alca.addEventListener('pointercancel', soltar);
  };

  return (
    <ul ref={lista} className={`ordenavel ${grade ? 'grade' : ''} ${className}`}>
      {itens.map((item, i) => {
        const k = chave(item, i);
        return (
          <li key={k} data-movendo={movendo === k || undefined}>
            <button
              type="button"
              className="alca"
              aria-label={`Mudar a posição${nome ? ` de ${nome(item)}` : ''}. Use as setas do teclado.`}
              title="Arraste para mudar a ordem"
              onPointerDown={(e) => segurar(e, k)}
              onKeyDown={(e) => {
                const passo = e.key === 'ArrowUp' || (grade && e.key === 'ArrowLeft') ? -1 : e.key === 'ArrowDown' || (grade && e.key === 'ArrowRight') ? 1 : 0;
                if (!passo) return;
                e.preventDefault();
                if (mover(i, i + passo)) aoSoltar?.(atual.current);
              }}
            >
              <Alca />
            </button>
            {children(item, i)}
          </li>
        );
      })}
    </ul>
  );
}

/** Mantém a cópia local de uma lista que pode ser reordenada e volta ao que está no banco quando ele muda. */
export function usarOrdem<T extends { id: string }>(itens: T[] | undefined): [T[], (i: T[]) => void] {
  const [local, setLocal] = useState<T[]>(itens ?? []);
  const [base, setBase] = useState(itens);
  if (itens !== base) { setBase(itens); setLocal(itens ?? []); }
  return [local, setLocal];
}

export async function copiar(texto: string, aviso = 'Copiado.') {
  try {
    await navigator.clipboard.writeText(texto);
    avisar(aviso);
  } catch {
    avisar('Não consegui copiar. Selecione o texto e copie.', { erro: true });
  }
}
