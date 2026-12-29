import type { APIRoute } from 'astro';
import { gerarICS } from '../dominio/links';

/** Agenda completa para assinar no celular: eventos futuros e os do último ano. */
export const GET: APIRoute = async ({ locals, url }) => {
  const site = await locals.site();
  const limite = Date.now() - 365 * 86_400_000;
  const eventos = site.dados.eventos.filter((e) => Date.parse(e.inicio) > limite);
  return new Response(gerarICS(eventos, site, url.origin), {
    headers: { 'content-type': 'text/calendar; charset=utf-8', 'cache-control': 'public, max-age=3600' },
  });
};
