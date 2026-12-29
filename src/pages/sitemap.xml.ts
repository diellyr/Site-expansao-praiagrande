import type { APIRoute } from 'astro';
import { escapar } from '../dominio/texto';

export const GET: APIRoute = async ({ locals, url }) => {
  const site = await locals.site();
  const { dados } = site;
  // Integrantes fica de fora de propósito: a página mostra rostos e nomes e nunca é indexada.
  const caminhos = !site.config.aparecer_no_google ? [] : [
    ...dados.paginas.filter((p) => p.slug !== 'integrantes').map((p) => (p.slug === 'inicio' ? '/' : `/${p.slug}`)),
    '/eventos/calendario',
    '/eventos/realizados',
    ...dados.eventos.map((e) => `/eventos/${e.slug}`),
    ...dados.congregacoes.map((c) => `/congregacoes/${c.slug}`),
    ...dados.departamentos.map((d) => `/departamentos/${d.slug}`),
    ...dados.estudos.map((e) => `/aprendizado/${e.slug}`),
  ];
  const corpo = caminhos.map((c) => `  <url><loc>${escapar(new URL(c, url).href)}</loc></url>`).join('\n');
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${corpo}\n</urlset>\n`, {
    headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' },
  });
};
