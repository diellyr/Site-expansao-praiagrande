import type { EstudoCompleto } from '../dominio/tipos';
import { provedorSemente, provedorSupabase } from '../dados/provedor';
import { Site } from './site';

const FRESCO = 60_000;
const ACEITAVEL = 30 * 60_000;

let memoria: { site: Site; em: number } | null = null;
let renovandoDesde = 0;
const estudos = new Map<string, { estudo: EstudoCompleto | null; em: number }>();

async function buscar(): Promise<Site> {
  const site = new Site(await provedorSupabase.conteudo());
  memoria = { site, em: Date.now() };
  return site;
}

interface Opcoes {
  /** Ignora o que está guardado (usado por quem está editando o site). */
  agora?: boolean;
  /** Mantém uma tarefa viva depois que a resposta foi enviada. */
  depois?: (tarefa: Promise<unknown>) => void;
}

/**
 * Entrega o conteúdo do site. A cópia em memória vale por um minuto; depois disso o visitante
 * ainda recebe a cópia na hora e a atualização acontece em segundo plano.
 */
export async function obterSite({ agora = false, depois }: Opcoes = {}): Promise<Site> {
  const idade = memoria ? Date.now() - memoria.em : Infinity;
  if (!agora && memoria && idade < FRESCO) return memoria.site;
  if (!agora && memoria && idade < ACEITAVEL && depois) {
    if (Date.now() - renovandoDesde > 10_000) {
      renovandoDesde = Date.now();
      depois(buscar().catch((erro) => console.error('Atualização do conteúdo falhou:', erro)));
    }
    return memoria.site;
  }
  try {
    return await buscar();
  } catch (erro) {
    console.error('Banco indisponível, usando a última cópia:', erro);
    if (memoria) return memoria.site;
    const site = new Site(await provedorSemente.conteudo());
    // Guarda por pouco tempo: na próxima visita tenta o banco de novo.
    memoria = { site, em: Date.now() - FRESCO + 5_000 };
    return site;
  }
}

export async function obterEstudo(slug: string, agora = false): Promise<EstudoCompleto | null> {
  const guardado = estudos.get(slug);
  if (!agora && guardado && Date.now() - guardado.em < 5 * FRESCO) return guardado.estudo;
  try {
    const estudo = await provedorSupabase.estudo(slug);
    estudos.set(slug, { estudo, em: Date.now() });
    return estudo;
  } catch (erro) {
    console.error('Estudo indisponível no banco, usando a cópia:', erro);
    return guardado?.estudo ?? provedorSemente.estudo(slug);
  }
}

export function esquecerConteudo() {
  memoria = null;
  estudos.clear();
}
