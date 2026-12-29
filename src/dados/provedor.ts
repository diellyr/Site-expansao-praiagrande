import type { Conteudo, EstudoCompleto } from '../dominio/tipos';
import { SUPABASE_CHAVE, SUPABASE_URL } from '../config/supabase';
import semente from '../../seed/conteudo.json';

/** De onde vem o conteúdo do site. As páginas nunca falam com o banco direto, só com o serviço. */
export interface ProvedorConteudo {
  /** Muda a cada edição no painel: evita baixar tudo de novo quando nada mudou. */
  versao(): Promise<string>;
  conteudo(): Promise<Conteudo>;
  estudo(slug: string): Promise<EstudoCompleto | null>;
}

const estudosSemente = import.meta.glob<{ default: unknown }>('../../seed/estudos/*.json');

/** Cópia embutida no próprio site: garante que ele nunca fique vazio, mesmo com o banco fora do ar. */
export const provedorSemente: ProvedorConteudo = {
  async versao() {
    return (semente as unknown as Conteudo).versao;
  },
  async conteudo() {
    return semente as unknown as Conteudo;
  },
  async estudo(slug) {
    const carregar = estudosSemente[`../../seed/estudos/${slug}.json`];
    return carregar ? ((await carregar()).default as EstudoCompleto) : null;
  },
};

async function rpc<T>(funcao: string, parametros: Record<string, string> = {}): Promise<T> {
  const url = new URL(`${SUPABASE_URL}/rest/v1/rpc/${funcao}`);
  for (const [k, v] of Object.entries(parametros)) url.searchParams.set(k, v);
  const resposta = await fetch(url, {
    headers: { apikey: SUPABASE_CHAVE, accept: 'application/json' },
    signal: AbortSignal.timeout(4000),
  });
  if (!resposta.ok) throw new Error(`Supabase respondeu ${resposta.status} em ${funcao}`);
  return resposta.json() as Promise<T>;
}

export const provedorSupabase: ProvedorConteudo = {
  versao: () => rpc<string>('versao_do_site'),
  conteudo: () => rpc<Conteudo>('conteudo_do_site'),
  estudo: (slug) => rpc<EstudoCompleto | null>('estudo_publico', { p_slug: slug }),
};
