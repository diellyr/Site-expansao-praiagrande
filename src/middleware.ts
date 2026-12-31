import { defineMiddleware } from 'astro:middleware';
import { obterSite } from './servicos/conteudo';
import { destinoAntigo } from './dados/enderecos-antigos';
import type { Site } from './servicos/site';

/** As escolhas ainda não salvas da tela Fotos e transições, que a prévia do painel manda no endereço. */
function experiencia(url: URL): unknown {
  const pedido = url.searchParams.get('movimento');
  if (!pedido || pedido.length > 8_000) return undefined;
  try { return JSON.parse(pedido); } catch { return undefined; }
}

export const onRequest = defineMiddleware(async (contexto, seguir) => {
  const { url, cookies, locals } = contexto;
  const interno = /^\/(painel|entrar)(\/|$)/.test(url.pathname);

  locals.editando = cookies.get('expansao-editando')?.value === '1';
  locals.previaDaFesta = locals.editando && url.searchParams.has('festa');
  const teste = locals.editando ? experiencia(url) : undefined;
  let site: Promise<Site> | undefined;
  locals.site = () => {
    const ctx = (locals as { cfContext?: { waitUntil(p: Promise<unknown>): void } }).cfContext;
    return (site ??= obterSite({ agora: locals.editando, depois: ctx ? (t) => ctx.waitUntil(t) : undefined }).then((s) => (teste ? s.experimentar(teste) : s)));
  };

  const antigo = destinoAntigo(url.pathname);
  // Uma página criada no painel com o mesmo endereço tem preferência sobre o desvio.
  if (antigo && !(await locals.site()).pagina(url.pathname.slice(1))) return contexto.redirect(antigo, 301);

  const resposta = await seguir();
  if (resposta.headers.get('content-type')?.includes('text/html')) {
    resposta.headers.set('X-Content-Type-Options', 'nosniff');
    resposta.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
    resposta.headers.set('X-Frame-Options', 'SAMEORIGIN');
    resposta.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    resposta.headers.set('Strict-Transport-Security', 'max-age=31536000');
    if (interno || locals.editando) resposta.headers.set('Cache-Control', 'private, no-store');
    else if (!resposta.headers.has('Cache-Control')) resposta.headers.set('Cache-Control', 'public, max-age=0, must-revalidate');
    if (interno) resposta.headers.set('X-Robots-Tag', 'noindex, nofollow');
  }
  return resposta;
});
