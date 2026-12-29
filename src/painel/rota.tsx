import { useSyncExternalStore, type AnchorHTMLAttributes } from 'react';

const BASE = '/painel';
type Guarda = () => Promise<boolean>;
let guarda: Guarda | null = null;
let atual = typeof location === 'undefined' ? '' : location.pathname + location.search;
const ouvintes = new Set<() => void>();

const avisar = () => { atual = location.pathname + location.search; ouvintes.forEach((f) => f()); };

/** Enquanto existir, pergunta antes de sair da tela (formulário com mudanças que ainda não foram salvas). */
export function guardarSaida(g: Guarda | null) { guarda = g; }

const endereco = (rota: string) => `${BASE}${rota ? `/${rota}` : ''}`;

export async function irPara(rota: string, { trocar = false, manter = false } = {}) {
  if (guarda && !(await guarda())) return;
  guarda = null;
  history[trocar ? 'replaceState' : 'pushState'](null, '', endereco(rota));
  avisar();
  if (!manter) scrollTo(0, 0);
}

if (typeof window !== 'undefined') {
  addEventListener('popstate', async () => {
    if (!guarda) return avisar();
    const destino = location.pathname + location.search;
    history.pushState(null, '', atual);
    if (await guarda()) { guarda = null; history.pushState(null, '', destino); avisar(); }
  });
  addEventListener('beforeunload', (e) => { if (guarda) e.preventDefault(); });
}

const assinar = (f: () => void) => { ouvintes.add(f); return () => { ouvintes.delete(f); }; };

/** Partes do endereço depois de /painel. Em /painel/eventos/novo: ['eventos', 'novo']. */
export function usarRota(): { partes: string[]; busca: URLSearchParams } {
  const url = useSyncExternalStore(assinar, () => atual);
  const [caminho, busca = ''] = url.split('?');
  return { partes: decodeURI(caminho).slice(BASE.length).split('/').filter(Boolean), busca: new URLSearchParams(busca) };
}

/** `manter` deixa a rolagem onde está (lista e detalhe lado a lado). */
export function Elo({ para, manter, onClick, ...resto }: AnchorHTMLAttributes<HTMLAnchorElement> & { para: string; manter?: boolean }) {
  return (
    <a
      {...resto}
      href={endereco(para)}
      onClick={(e) => {
        onClick?.(e);
        if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        irPara(para, { manter: manter && innerWidth >= 1100 });
      }}
    />
  );
}
