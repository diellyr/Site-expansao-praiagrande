import type { EstudoCompleto } from '../dominio/tipos';
import { provedorSemente, provedorSupabase } from '../dados/provedor';
import { Site } from './site';

/** Por este tempo a cópia em memória serve sem perguntar nada ao banco. */
const FRESCO = 3_000;
/** Quanto uma visita espera pela conferência antes de receber a cópia que já existe. */
const PACIENCIA = 1_500;
/** Depois de uma falha, as próximas visitas não ficam esperando pelo banco. */
const TREGUA = 15_000;

// O site roda em várias cópias ao mesmo tempo na Cloudflare, cada uma com a sua memória.
let memoria: { site: Site; vez: number } | null = null;
let conferirEm = 0;
let vezes = 0;

/** Pergunta primeiro se algo mudou. O conteúdo inteiro só é baixado de novo depois de uma edição. */
async function buscar(): Promise<Site> {
  const vez = ++vezes;
  const inicio = Date.now();
  const versao = memoria && (await provedorSupabase.versao());
  const site = memoria && versao === memoria.site.dados.versao ? memoria.site : new Site(await provedorSupabase.conteudo());
  // Uma busca antiga que demorou não passa por cima de outra mais nova.
  if (!memoria || vez > memoria.vez) {
    memoria = { site, vez };
    conferirEm = inicio + FRESCO;
  }
  return site;
}

interface Opcoes {
  /** Espera a conferência até o fim (usado por quem está editando o site). */
  agora?: boolean;
  /** Mantém uma tarefa viva depois que a resposta foi enviada. */
  depois?: (tarefa: Promise<unknown>) => void;
}

/** Entrega o conteúdo do site em dia. Se o banco demorar ou falhar, vale a última cópia. */
export async function obterSite({ agora = false, depois }: Opcoes = {}): Promise<Site> {
  const copia = memoria?.site;
  if (copia && !agora && Date.now() < conferirEm) return copia;

  const busca = buscar().catch((erro) => {
    console.error('Banco indisponível, usando a última cópia:', erro);
    conferirEm = Date.now() + TREGUA;
    return memoria?.site;
  });
  if (copia && !agora) {
    const demora = new Promise<undefined>((pronto) => setTimeout(pronto, PACIENCIA));
    const site = await Promise.race([busca, demora]);
    if (site) return site;
    conferirEm = Math.max(conferirEm, Date.now() + FRESCO);
    depois?.(busca);
    return copia;
  }

  const site = await busca;
  if (site) return site;
  // Primeira visita com o banco fora do ar: usa a cópia embutida e logo tenta de novo.
  memoria = { site: new Site(await provedorSemente.conteudo()), vez: 0 };
  conferirEm = Date.now() + 5_000;
  return memoria.site;
}

const estudos = new Map<string, { estudo: EstudoCompleto | null; versao: string; valeAte: number }>();

/** O estudo guardado vale enquanto a versão do site for a mesma. */
export async function obterEstudo(slug: string, site: Site): Promise<EstudoCompleto | null> {
  const { versao } = site.dados;
  const guardado = estudos.get(slug);
  if (guardado && guardado.versao === versao && Date.now() < guardado.valeAte) return guardado.estudo;
  try {
    const estudo = await provedorSupabase.estudo(slug);
    estudos.set(slug, { estudo, versao, valeAte: Infinity });
    return estudo;
  } catch (erro) {
    console.error('Estudo indisponível no banco, usando a cópia:', erro);
    const estudo = guardado?.estudo ?? (await provedorSemente.estudo(slug));
    estudos.set(slug, { estudo, versao, valeAte: Date.now() + TREGUA });
    return estudo;
  }
}
