import type { APIRoute } from 'astro';
import { esquecerConteudo } from '../../servicos/conteudo';

/** O painel chama este endereço depois de salvar, para o site buscar o conteúdo novo no banco. */
export const POST: APIRoute = ({ locals }) => {
  if (locals.editando) esquecerConteudo();
  return new Response(null, { status: 204, headers: { 'cache-control': 'no-store' } });
};
