import { SUPABASE_URL } from '../config/supabase';
import type { Midia } from './tipos';

const BASE: Record<Midia['origem'], string> = {
  site: '/midia/',
  storage: `${SUPABASE_URL}/storage/v1/object/public/midia/`,
  externo: '',
};

/** Endereço do arquivo na largura mais próxima da pedida (sempre igual ou maior, quando existe). */
export function urlMidia(m: Midia, largura = 960): string {
  const base = BASE[m.origem] + m.caminho;
  if (m.origem === 'externo') return base;
  if (!m.larguras.length) return `${base}.${m.ext}`;
  const w = m.larguras.find((x) => x >= largura) ?? m.larguras[m.larguras.length - 1];
  return `${base}-${w}.${m.ext}`;
}

export function srcsetMidia(m: Midia): string | undefined {
  if (m.origem === 'externo' || m.larguras.length < 2) return undefined;
  return m.larguras.map((w) => `${BASE[m.origem]}${m.caminho}-${w}.${m.ext} ${w}w`).join(', ');
}

export const focoMidia = (m: Midia) => `${m.foco?.[0] ?? 50}% ${m.foco?.[1] ?? 50}%`;
