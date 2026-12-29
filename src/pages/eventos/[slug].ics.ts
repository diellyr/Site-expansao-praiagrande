import type { APIRoute } from 'astro';
import { gerarICS } from '../../dominio/links';

export const GET: APIRoute = async ({ params, locals, url }) => {
  const site = await locals.site();
  const e = site.evento(params.slug!);
  if (!e) return new Response('Evento não encontrado', { status: 404 });
  return new Response(gerarICS([e], site, url.origin, e.titulo), {
    headers: { 'content-type': 'text/calendar; charset=utf-8', 'content-disposition': `attachment; filename="${e.slug}.ics"` },
  });
};
