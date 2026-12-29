import type { APIRoute } from 'astro';

/** O painel chama este endereço depois de salvar, para os visitantes também receberem o conteúdo novo na hora. */
export const POST: APIRoute = async ({ locals }) => {
  if (locals.editando) await locals.site();
  return new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } });
};
