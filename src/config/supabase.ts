/**
 * Endereço e chave pública do projeto no Supabase.
 * A chave "publishable" pode ficar no código: quem protege os dados são as regras (RLS) do banco.
 * Para testar com outro banco, crie um arquivo .env com PUBLIC_SUPABASE_URL e PUBLIC_SUPABASE_CHAVE.
 */
const PROJETO = 'https://klwxzzsvgmyzlzokmzey.supabase.co';
const CHAVE_PUBLICA = 'sb_publishable_qyF6Or18HDg3y9NdzU_8wg_xJUZ150X';

export const SUPABASE_URL: string = import.meta.env.PUBLIC_SUPABASE_URL || PROJETO;
export const SUPABASE_CHAVE: string = import.meta.env.PUBLIC_SUPABASE_CHAVE || CHAVE_PUBLICA;
