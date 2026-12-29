import { createClient } from '@supabase/supabase-js';
import { SUPABASE_CHAVE, SUPABASE_URL } from '../config/supabase';

/** Conexão do painel com o banco. Cada pedido vai com o acesso de quem entrou, e o banco decide o que ela pode. */
export const banco = createClient(SUPABASE_URL, SUPABASE_CHAVE, {
  auth: { storageKey: 'expansao-acesso', persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
});
