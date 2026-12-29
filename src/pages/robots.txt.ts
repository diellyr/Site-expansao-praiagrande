import type { APIRoute } from 'astro';

export const GET: APIRoute = async ({ locals, url }) => {
  const site = await locals.site();
  // Quem decide se o site aparece no Google é a etiqueta "robots" de cada página (Configurações do painel).
  // Aqui os robôs continuam liberados para que as prévias do WhatsApp e do Instagram funcionem.
  const linhas = ['User-agent: *', 'Disallow: /painel', 'Disallow: /entrar', 'Disallow: /api/', 'Allow: /'];
  if (site.config.aparecer_no_google) linhas.push('', `Sitemap: ${new URL('/sitemap.xml', url).href}`);
  return new Response(`${linhas.join('\n')}\n`, { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
};
