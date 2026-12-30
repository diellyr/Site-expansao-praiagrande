import type { APIRoute } from 'astro';
import { gerarICS } from '../dominio/links';

/** Agenda para assinar no celular: eventos futuros e os do último ano. Com ?arquivo, só os próximos, para baixar. */
export const GET: APIRoute = async ({ locals, url }) => {
  const site = await locals.site();
  const tipo = 'text/calendar; charset=utf-8';
  if (url.searchParams.has('arquivo')) {
    const eventos = site.proximos().filter((e) => !e.cancelado);
    return new Response(gerarICS(eventos, site, url.origin), {
      headers: { 'content-type': tipo, 'cache-control': 'no-cache', 'content-disposition': 'attachment; filename="calendario-expansao.ics"' },
    });
  }
  const limite = Date.now() - 365 * 86_400_000;
  const eventos = site.dados.eventos.filter((e) => Date.parse(e.inicio) > limite);
  return new Response(gerarICS(eventos, site, url.origin), { headers: { 'content-type': tipo, 'cache-control': 'public, max-age=3600' } });
};
