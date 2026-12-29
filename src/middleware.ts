import { defineMiddleware } from 'astro:middleware';
import { obterSite } from './servicos/conteudo';
import { destinoAntigo } from './dados/enderecos-antigos';
import type { Site } from './servicos/site';

export const onRequest = defineMiddleware(async (contexto, seguir) => {
  const { url, cookies, locals, request } = contexto;
  const antigo = destinoAntigo(url.pathname);
  if (antigo) return contexto.redirect(antigo, 301);

  locals.editando = cookies.get('expansao-editando')?.value === '1';
  let site: Promise<Site> | undefined;
  locals.site = () => {
    const ctx = (locals as { cfContext?: { waitUntil(p: Promise<unknown>): void } }).cfContext;
    return (site ??= obterSite({ agora: locals.editando, depois: ctx ? (t) => ctx.waitUntil(t) : undefined }));
  };

  const resposta = await seguir();
  if (request.method === 'GET' && resposta.headers.get('content-type')?.includes('text/html')) {
    resposta.headers.set('X-Content-Type-Options', 'nosniff');
    resposta.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
    resposta.headers.set('X-Frame-Options', 'SAMEORIGIN');
    resposta.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    resposta.headers.set('Strict-Transport-Security', 'max-age=31536000');
    if (!resposta.headers.has('Cache-Control')) resposta.headers.set('Cache-Control', 'public, max-age=0, must-revalidate');
  }
  return resposta;
});
