// Leva o conteúdo de seed/ para o banco. Pode rodar mais de uma vez: atualiza pelo id, sem duplicar.
//
//   ADMIN_EMAIL=... ADMIN_SENHA=... node supabase/semear.mjs
//
// Usa o projeto de src/config/supabase.ts. Para outro banco, informe SUPABASE_URL e SUPABASE_CHAVE.
import { readFileSync, readdirSync } from 'node:fs';

const raiz = new URL('..', import.meta.url);
const ler = (caminho) => JSON.parse(readFileSync(new URL(caminho, raiz), 'utf8'));
const config = readFileSync(new URL('src/config/supabase.ts', raiz), 'utf8');
const doCodigo = (nome) => config.match(new RegExp(`${nome} = '([^']+)'`))[1];

const URL_BASE = process.env.SUPABASE_URL ?? doCodigo('SUPABASE_URL');
const CHAVE = process.env.SUPABASE_CHAVE ?? doCodigo('SUPABASE_CHAVE');
const { ADMIN_EMAIL, ADMIN_SENHA } = process.env;
if (!ADMIN_EMAIL || !ADMIN_SENHA) throw new Error('Informe ADMIN_EMAIL e ADMIN_SENHA de um administrador.');

async function pedir(caminho, opcoes = {}) {
  const r = await fetch(`${URL_BASE}${caminho}`, { ...opcoes, headers: { apikey: CHAVE, 'content-type': 'application/json', ...opcoes.headers } });
  const texto = await r.text();
  if (!r.ok) throw new Error(`${r.status} em ${caminho}: ${texto.slice(0, 400)}`);
  return texto ? JSON.parse(texto) : null;
}

const { access_token } = await pedir('/auth/v1/token?grant_type=password', {
  method: 'POST',
  body: JSON.stringify({ email: ADMIN_EMAIL, password: ADMIN_SENHA }),
});
const autorizacao = { authorization: `Bearer ${access_token}` };

async function gravar(tabela, linhas) {
  if (!linhas.length) return;
  // O PostgREST pede as mesmas colunas em todas as linhas de um envio.
  const colunas = [...new Set(linhas.flatMap(Object.keys))];
  const iguais = linhas.map((l) => Object.fromEntries(colunas.map((c) => [c, l[c] ?? null])));
  await pedir(`/rest/v1/${tabela}?on_conflict=id&columns=${colunas.join(',')}`, {
    method: 'POST',
    headers: { ...autorizacao, prefer: 'resolution=merge-duplicates,return=minimal,missing=default' },
    body: JSON.stringify(iguais),
  });
  console.log(tabela.padEnd(22), linhas.length);
}

const paisPrimeiro = (linhas) => [linhas.filter((l) => !l.pai_id), linhas.filter((l) => l.pai_id)];
const c = ler('seed/conteudo.json');
const interno = ler('seed/interno.json');

await pedir('/rest/v1/configuracoes?id=eq.1', { method: 'PATCH', headers: { ...autorizacao, prefer: 'return=minimal' }, body: JSON.stringify({ dados: c.config }) });
await gravar('midias', c.midias);
await gravar('paginas', c.paginas);
for (const nivel of paisPrimeiro(c.menu)) await gravar('menu_itens', nivel);
await gravar('versiculos', c.versiculos);
await gravar('congregacoes', c.congregacoes);
await gravar('integrantes', c.integrantes);
for (const nivel of paisPrimeiro(c.departamentos)) await gravar('departamentos', nivel);
await gravar('departamento_equipe', c.equipe);
await gravar('eventos', c.eventos);
await gravar('albuns', c.albuns.map(({ fotos, ...a }) => a));
await gravar('album_fotos', c.albuns.flatMap((a) => a.fotos.map((f) => ({ ...f, album_id: a.id }))));
await gravar('videos', c.videos);
for (const arquivo of readdirSync(new URL('seed/estudos/', raiz))) {
  const { perguntas = [], total_perguntas, ...estudo } = ler(`seed/estudos/${arquivo}`);
  await gravar('estudos', [estudo]);
  await gravar('quiz_perguntas', perguntas.map((p) => ({ ...p, estudo_id: estudo.id })));
}
await gravar('grupos', interno.grupos);
await gravar('avisos', interno.avisos);
console.log('Pronto.');
