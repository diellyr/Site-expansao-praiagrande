// Contas do painel.
// "cadastrar" é aberta: a pessoa cria a própria conta pelo site e ela nasce esperando a aprovação de um administrador.
// O resto (criar, gerar senha provisória, trocar o e-mail e excluir) só um administrador ativo pode chamar.
// A senha provisória aparece uma única vez, na resposta.

const URL_BASE = Deno.env.get('SUPABASE_URL')!;

function chaveDeServico(): string {
  const novas = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}');
  return novas.default ?? Object.values(novas)[0] ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
}
const CHAVE = chaveDeServico();

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, x-client-info, apikey, content-type',
  'access-control-allow-methods': 'POST, OPTIONS',
};
const responder = (dados: unknown, status = 200) =>
  new Response(JSON.stringify(dados), { status, headers: { ...CORS, 'content-type': 'application/json', 'cache-control': 'no-store' } });

/** Erro com texto pronto para mostrar a quem está usando o painel. */
class Aviso extends Error {
  constructor(mensagem: string, readonly status = 400) { super(mensagem); }
}

interface Erro { code?: string; error_code?: string; msg?: string; message?: string }

function explicar(e: Erro): string {
  const codigo = e.error_code ?? e.code ?? '';
  if (codigo === 'email_exists' || codigo === 'user_already_exists') return 'Já existe uma conta com este e-mail.';
  if (codigo === 'email_address_invalid' || codigo === 'validation_failed') return 'Confira o e-mail: ele não foi aceito.';
  if (codigo === 'weak_password') return 'Esta senha é fácil de adivinhar. Escolha outra.';
  if (codigo === '23505') return 'Esta ficha de integrante já está ligada a outro acesso.';
  if (codigo === 'P0001' && e.message) return e.message;
  if (codigo === 'user_not_found') return 'Esta conta não existe mais.';
  return 'Não consegui concluir. Tente de novo em alguns instantes.';
}

async function pedir(metodo: string, caminho: string, { corpo, token = CHAVE, prefer }: { corpo?: unknown; token?: string; prefer?: string } = {}) {
  const r = await fetch(URL_BASE + caminho, {
    method: metodo,
    headers: { apikey: CHAVE, authorization: `Bearer ${token}`, 'content-type': 'application/json', ...(prefer ? { prefer } : {}) },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  });
  const texto = await r.text();
  const dados = texto ? JSON.parse(texto) : null;
  if (!r.ok) {
    console.error(metodo, caminho.split('?')[0], r.status, texto.slice(0, 300));
    throw new Aviso(explicar(dados ?? {}), r.status >= 500 ? 502 : 400);
  }
  return dados;
}

/** Fácil de ditar e de digitar: sem letras e números que se confundem. */
function novaSenha(): string {
  const grupos = ['ABCDEFGHJKMNPQRSTUVWXYZ', 'abcdefghjkmnpqrstuvwxyz', '23456789'];
  const sortear = (letras: string) => {
    const limite = 256 - (256 % letras.length);
    for (;;) {
      const [n] = crypto.getRandomValues(new Uint8Array(1));
      if (n < limite) return letras[n % letras.length];
    }
  };
  const bloco = () => sortear(grupos[0]) + sortear(grupos[1]) + sortear(grupos[2]) + sortear(grupos.join(''));
  return [bloco(), bloco(), bloco()].join('-');
}

const texto = (v: unknown, max: number) => String(v ?? '').trim().slice(0, max);
const uuid = (v: unknown) => (/^[0-9a-f-]{36}$/i.test(String(v ?? '')) ? String(v) : null);

function lerEmail(v: unknown): string {
  const email = texto(v, 160).toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(email)) throw new Aviso('Confira o e-mail: parece que falta alguma parte.');
  return email;
}

/** O id, quando ele existe mesmo na tabela. */
async function existente(tabela: 'congregacoes' | 'departamentos', v: unknown): Promise<string | null> {
  const id = uuid(v);
  return id && (await pedir('GET', `/rest/v1/${tabela}?id=eq.${id}&select=id`)).length ? id : null;
}

const criarUsuario = (nome: string, email: string, senha: string): Promise<{ id: string }> =>
  pedir('POST', '/auth/v1/admin/users', { corpo: { email, password: senha, email_confirm: true, user_metadata: { nome } } });

/** Sem perfil completo a conta não serve para nada: melhor não deixar pela metade. */
async function completar(id: string, resto: () => Promise<unknown>) {
  try {
    await resto();
  } catch (erro) {
    await pedir('DELETE', `/auth/v1/admin/users/${id}`).catch(() => {});
    throw erro;
  }
}

async function cadastrar(req: Request, d: Record<string, unknown>) {
  // Campo invisível para pessoas: quem preenche é robô. Responde como se tivesse dado certo.
  if (texto(d.site, 10)) return { ok: true };
  const nome = texto(d.nome, 120);
  const telefone = texto(d.telefone, 40);
  const senha = String(d.senha ?? '');
  if (!nome) throw new Aviso('Escreva o seu nome.');
  const email = lerEmail(d.email);
  if (!telefone) throw new Aviso('Deixe o seu WhatsApp: é por ele que a gente confirma que é você.');
  if (senha.length < 8 || !/[a-z]/i.test(senha) || !/\d/.test(senha)) throw new Aviso('A senha precisa ter pelo menos 8 caracteres, com letras e números.');
  if (new TextEncoder().encode(senha).length > 72) throw new Aviso('A senha ficou longa demais. Use até 72 caracteres.');

  const ip = req.headers.get('cf-connecting-ip') ?? (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim();
  await pedir('POST', '/rest/v1/rpc/conter_cadastro', { corpo: { p_ip: ip } });
  const { id } = await criarUsuario(nome, email, senha);
  await completar(id, async () => pedir('PATCH', `/rest/v1/perfis?id=eq.${id}`, {
    prefer: 'return=minimal',
    corpo: { telefone, congregacao_id: await existente('congregacoes', d.congregacao_id), departamento_informado: await existente('departamentos', d.departamento_id) },
  }));
  return { ok: true };
}

interface Admin { id: string; nome: string; token: string }

/** O histórico registra quem pediu, e não "o sistema". */
async function assinar(admin: Admin, id: string, acao: 'criou' | 'excluiu') {
  await pedir('PATCH', `/rest/v1/auditoria?tabela=eq.perfis&registro_id=eq.${id}&acao=eq.${acao}&quem=is.null`, { corpo: { quem: admin.id, quem_nome: admin.nome }, prefer: 'return=minimal' });
}

async function criar(admin: Admin, d: Record<string, unknown>) {
  const nome = texto(d.nome, 120);
  if (!nome) throw new Aviso('Escreva o nome da pessoa.');
  const email = lerEmail(d.email);
  const papel = d.papel === 'admin' || d.papel === 'integrante' ? d.papel : await existente('departamentos', d.papel);
  if (!papel) throw new Aviso('Escolha a função.');

  const senha = novaSenha();
  const { id } = await criarUsuario(nome, email, senha);
  await completar(id, async () => {
    await assinar(admin, id, 'criou');
    let integrante = uuid(d.integrante_id);
    if (!integrante && d.criar_ficha === true) {
      const slug = `${nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70) || 'integrante'}-${id.slice(0, 4)}`;
      const [ficha] = await pedir('POST', '/rest/v1/integrantes', { corpo: { slug, nome, publicado: false, congregacao_id: uuid(d.congregacao_id), ordem: 999 }, token: admin.token, prefer: 'return=representation' });
      integrante = ficha.id;
    }
    await pedir('PATCH', `/rest/v1/perfis?id=eq.${id}`, {
      token: admin.token,
      prefer: 'return=minimal',
      corpo: { nome, papel, status: 'ativo', telefone: texto(d.telefone, 40), congregacao_id: uuid(d.congregacao_id), integrante_id: integrante, precisa_trocar_senha: true },
    });
  });
  return { id, email, senha };
}

async function gerarSenha(admin: Admin, d: Record<string, unknown>) {
  const id = uuid(d.id);
  if (!id) throw new Aviso('Escolha a pessoa.');
  const senha = novaSenha();
  const usuario = await pedir('PUT', `/auth/v1/admin/users/${id}`, { corpo: { password: senha } });
  await pedir('PATCH', `/rest/v1/perfis?id=eq.${id}`, { token: admin.token, corpo: { precisa_trocar_senha: true }, prefer: 'return=minimal' });
  const pedido = uuid(d.solicitacao_id);
  if (pedido) await pedir('PATCH', `/rest/v1/solicitacoes_acesso?id=eq.${pedido}`, { corpo: { situacao: 'aprovada' }, prefer: 'return=minimal' });
  return { id, email: usuario.email, senha };
}

async function trocarEmail(d: Record<string, unknown>) {
  const id = uuid(d.id);
  if (!id) throw new Aviso('Escolha a pessoa.');
  const email = lerEmail(d.email);
  await pedir('PUT', `/auth/v1/admin/users/${id}`, { corpo: { email, email_confirm: true } });
  return { id, email };
}

async function excluir(admin: Admin, d: Record<string, unknown>) {
  const id = uuid(d.id);
  if (!id) throw new Aviso('Escolha a pessoa.');
  if (id === admin.id) throw new Aviso('Você não pode excluir a sua própria conta.');
  await pedir('DELETE', `/auth/v1/admin/users/${id}`);
  await assinar(admin, id, 'excluiu');
  return { id };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (req.method !== 'POST') return responder({ erro: 'Pedido inválido.' }, 405);
  try {
    const { acao, ...dados } = await req.json().catch(() => ({}));
    if (acao === 'cadastrar') return responder(await cadastrar(req, dados));

    // Daqui para baixo, só administradores.
    const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
    const quem = token.split('.').length === 3 ? await pedir('GET', '/auth/v1/user', { token }).catch(() => null) : null;
    if (!quem?.id) throw new Aviso('Entre de novo para continuar.', 401);
    const [perfil] = await pedir('GET', `/rest/v1/perfis?id=eq.${quem.id}&papel=eq.admin&status=eq.ativo&precisa_trocar_senha=is.false&select=id,nome`);
    if (!perfil) throw new Aviso('Só administradores podem cuidar dos acessos.', 403);
    const admin: Admin = { ...perfil, token };

    if (acao === 'criar') return responder(await criar(admin, dados));
    if (acao === 'nova_senha') return responder(await gerarSenha(admin, dados));
    if (acao === 'trocar_email') return responder(await trocarEmail(dados));
    if (acao === 'excluir') return responder(await excluir(admin, dados));
    throw new Aviso('Pedido desconhecido.');
  } catch (erro) {
    if (erro instanceof Aviso) return responder({ erro: erro.message }, erro.status);
    console.error(erro);
    return responder({ erro: 'Não consegui concluir. Tente de novo em alguns instantes.' }, 500);
  }
});
