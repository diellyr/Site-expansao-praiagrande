// Confere as regras de acesso com pessoas de verdade (de cada tipo) em uma cópia LOCAL do banco.
//
//   npx supabase start && SUPABASE_URL=... SUPABASE_CHAVE=... SERVICO=... node supabase/testar-regras.mjs
//
// Cria e apaga contas de teste: por segurança, só roda em localhost.
const { SUPABASE_URL, SUPABASE_CHAVE, SERVICO } = process.env;
if (!/127\.0\.0\.1|localhost/.test(SUPABASE_URL ?? '')) throw new Error('Este teste só roda na cópia local do banco.');

let falhas = 0;
let feitos = 0;
const conferir = (nome, certo, detalhe = '') => {
  feitos += 1;
  if (!certo) falhas += 1;
  if (!certo || process.env.TUDO) console.log(certo ? '  ok   ' : '  FALHA', nome, certo ? '' : detalhe);
};

async function chamar(metodo, caminho, { token, corpo, prefer = 'return=representation', cabecalhos } = {}) {
  const r = await fetch(SUPABASE_URL + caminho, {
    method: metodo,
    headers: { apikey: token === SERVICO ? SERVICO : SUPABASE_CHAVE, ...(token ? { authorization: `Bearer ${token}` } : {}), 'content-type': 'application/json', prefer, ...cabecalhos },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  });
  const texto = await r.text();
  let dados = null;
  try { dados = texto ? JSON.parse(texto) : null; } catch { dados = texto; }
  return { status: r.status, dados };
}
const servico = (metodo, caminho, corpo) => chamar(metodo, caminho, { token: SERVICO, corpo });

async function pessoa(nome, papel, status = 'ativo', extra = {}) {
  const email = `${nome}@regras.local`;
  const antiga = (await servico('GET', `/rest/v1/perfis?email=eq.${email}&select=id`)).dados?.[0];
  if (antiga) await servico('DELETE', `/auth/v1/admin/users/${antiga.id}`);
  const criada = await servico('POST', '/auth/v1/admin/users', { email, password: 'Teste-regras-1', email_confirm: true, user_metadata: { nome, papel: 'admin' } });
  const id = criada.dados.id;
  const perfil = (await servico('GET', `/rest/v1/perfis?id=eq.${id}`)).dados[0];
  conferir(`${nome}: a conta nasce pendente e como integrante`, perfil?.status === 'pendente' && perfil?.papel === 'integrante', JSON.stringify(perfil));
  await servico('PATCH', `/rest/v1/perfis?id=eq.${id}`, { papel, status, ...extra });
  const t = await chamar('POST', '/auth/v1/token?grant_type=password', { corpo: { email, password: 'Teste-regras-1' } });
  return { id, nome, email, token: t.dados.access_token };
}

const lista = async (p, caminho) => (await chamar('GET', `/rest/v1/${caminho}`, { token: p?.token })).dados;
const quantos = async (p, caminho) => { const d = await lista(p, caminho); return Array.isArray(d) ? d.length : -1; };
const criar = (p, tabela, corpo) => chamar('POST', `/rest/v1/${tabela}`, { token: p?.token, corpo });
const mudar = (p, filtro, corpo) => chamar('PATCH', `/rest/v1/${filtro}`, { token: p?.token, corpo });
const apagar = (p, filtro) => chamar('DELETE', `/rest/v1/${filtro}`, { token: p?.token });
const rpc = (p, nome, corpo = {}) => chamar('POST', `/rest/v1/rpc/${nome}`, { token: p?.token, corpo });
const enviar = (tipo, dados, p, ip) => chamar('POST', '/rest/v1/rpc/enviar', { token: p?.token, corpo: { p_tipo: tipo, p_dados: dados }, cabecalhos: ip ? { 'cf-connecting-ip': ip } : {} });
const deu = (r) => r.status < 300 && (!Array.isArray(r.dados) || r.dados.length > 0);
const barrou = (r) => r.status >= 400 || (Array.isArray(r.dados) && r.dados.length === 0);

// ------------------------------------------------------------------ preparo

const integrantes = (await servico('GET', '/rest/v1/integrantes?select=id,nome&order=nome&limit=6')).dados;
const departamentos = (await servico('GET', '/rest/v1/departamentos?select=id,slug')).dados;
const adore = departamentos.find((d) => d.slug === 'adore').id;
const criative = departamentos.find((d) => d.slug === 'criative').id;
const conselheiros = departamentos.find((d) => d.slug === 'conselheiros').id;
const equipeAdore = (await servico('GET', `/rest/v1/departamento_equipe?departamento_id=eq.${adore}&lider=is.true&select=integrante_id`)).dados[0].integrante_id;

const admin = await pessoa('ana-admin', 'admin');
const lider = await pessoa('lia-lider', 'lider', 'ativo', { integrante_id: equipeAdore });
const membro = await pessoa('ivo-integrante', 'integrante', 'ativo', { integrante_id: integrantes.find((i) => i.id !== equipeAdore).id });
const outro = await pessoa('beto-integrante', 'integrante');
const pendente = await pessoa('pedro-pendente', 'admin', 'pendente');
const bloqueado = await pessoa('bia-bloqueada', 'admin', 'bloqueado');
const provisoria = await pessoa('caio-provisorio', 'admin', 'ativo', { precisa_trocar_senha: true });
const anonimo = null;

// ------------------------------------------------------------------ quem não deveria entrar

for (const p of [anonimo, pendente, bloqueado, provisoria]) {
  const quem = p?.nome ?? 'visitante';
  for (const t of ['midias', 'paginas', 'menu_itens', 'eventos', 'integrantes', 'aniversariantes', 'testemunhos', 'ideias', 'mensagens', 'avisos', 'escalas', 'grupos', 'grupo_posts', 'materiais', 'auditoria', 'solicitacoes_acesso', 'configuracoes', 'evento_presencas', 'permissoes', 'quiz_perguntas'])
    conferir(`${quem} não lê ${t}`, (await quantos(p, `${t}?limit=1`)) <= 0);
  conferir(`${quem} não cria evento`, barrou(await criar(p, 'eventos', { slug: 'invasao', titulo: 'x', inicio: '2030-01-01T00:00:00Z' })));
  conferir(`${quem} não muda configurações`, barrou(await mudar(p, 'configuracoes?id=eq.1', { dados: {} })));
  conferir(`${quem} não vê as pessoas`, barrou(await rpc(p, 'pessoas')));
  if (p) {
    conferir(`${quem} vê a própria situação`, (await rpc(p, 'meu_acesso')).dados?.perfil?.id === p.id);
    conferir(`${quem} não consegue se liberar`, barrou(await mudar(p, `perfis?id=eq.${p.id}`, { status: 'ativo', precisa_trocar_senha: false })));
  }
}
conferir('visitante não lê perfis', (await quantos(anonimo, 'perfis')) < 0);

// ------------------------------------------------------------------ integrante

conferir('integrante só vê o próprio perfil', (await quantos(membro, 'perfis')) === 1);
conferir('integrante não vira admin', barrou(await mudar(membro, `perfis?id=eq.${membro.id}`, { papel: 'admin' })));
conferir('integrante não troca o vínculo', barrou(await mudar(membro, `perfis?id=eq.${membro.id}`, { integrante_id: null })));
conferir('integrante muda o próprio telefone', deu(await mudar(membro, `perfis?id=eq.${membro.id}`, { telefone: '13 90000-0000' })));
conferir('integrante não mexe no perfil dos outros', barrou(await mudar(membro, `perfis?id=eq.${admin.id}`, { nome: 'x' })));
for (const [t, corpo] of [['eventos', { slug: 'ev-x', titulo: 'x', inicio: '2030-01-01T00:00:00Z' }], ['paginas', { slug: 'pg-x', titulo: 'x' }], ['midias', { caminho: 'x' }], ['avisos', { titulo: 'x' }], ['versiculos', { texto: 'x', referencia: 'y' }], ['albuns', { slug: 'al-x', titulo: 'x' }], ['materiais', { titulo: 'x' }], ['escalas', { titulo: 'x', inicio: '2030-01-01T00:00:00Z' }], ['grupos', { nome: 'x' }], ['integrantes', { slug: 'in-x', nome: 'x' }], ['aniversariantes', { nome: 'x', dia: 1, mes: 1 }], ['departamentos', { slug: 'de-x', nome: 'x' }], ['estudos', { slug: 'es-x', titulo: 'x' }], ['menu_itens', { rotulo: 'x', url: '/' }], ['ideias', { titulo: 'x' }], ['testemunhos', { nome: 'x', texto: 'y' }]])
  conferir(`integrante não cria em ${t}`, barrou(await criar(membro, t, corpo)));
conferir('integrante não lê mensagens', (await quantos(membro, 'mensagens')) === 0);
conferir('integrante não lê testemunhos com contato', (await quantos(membro, 'testemunhos')) === 0);
conferir('integrante não lê o histórico', (await quantos(membro, 'auditoria?limit=1')) === 0);
conferir('integrante só vê as próprias permissões', (await lista(membro, 'permissoes')).every((x) => x.papel === 'integrante'));
conferir('integrante vê os eventos', (await quantos(membro, 'eventos?limit=3')) === 3);
conferir('integrante vê as pessoas sem e-mail', (await rpc(membro, 'pessoas')).dados.every((x) => x.nome && !('email' in x) && !('telefone' in x)));

// ------------------------------------------------------------------ líder

const evento = await criar(lider, 'eventos', { slug: 'teste-lider', titulo: 'Teste do líder', inicio: '2030-01-01T22:00:00Z', publicado: false });
conferir('líder cria evento', deu(evento), JSON.stringify(evento));
conferir('integrante não vê rascunho de evento', (await quantos(membro, 'eventos?slug=eq.teste-lider')) === 0);
conferir('rascunho não sai no site', !(await rpc(null, 'conteudo_do_site')).dados.eventos.some((e) => e.slug === 'teste-lider'));
conferir('líder não cria página', barrou(await criar(lider, 'paginas', { slug: 'pg-lider', titulo: 'x' })));
conferir('líder não muda o menu', barrou(await mudar(lider, 'menu_itens?rotulo=eq.Eventos', { rotulo: 'x' })));
conferir('líder não muda configurações', barrou(await mudar(lider, 'configuracoes?id=eq.1', { dados: {} })));
conferir('líder não muda permissões', barrou(await mudar(lider, 'permissoes?papel=eq.lider&modulo=eq.paginas', { nivel: 2 })));
conferir('líder não promove ninguém', barrou(await mudar(lider, `perfis?id=eq.${membro.id}`, { papel: 'admin' })));
conferir('líder não vê pedidos de acesso', (await quantos(lider, 'solicitacoes_acesso')) === 0);
conferir('líder edita o próprio departamento', deu(await mudar(lider, `departamentos?id=eq.${adore}`, { lema: 'O louvor da mocidade' })));
conferir('líder não edita outro departamento', barrou(await mudar(lider, `departamentos?id=eq.${criative}`, { lema: 'x' })));
const naEquipe = await criar(lider, 'departamento_equipe', { departamento_id: adore, nome: 'Teste', funcao: 'Voz' });
conferir('líder põe gente na própria equipe', deu(naEquipe), JSON.stringify(naEquipe));
conferir('líder não põe gente em outra equipe', barrou(await criar(lider, 'departamento_equipe', { departamento_id: criative, nome: 'Teste' })));
conferir('líder não leva a pessoa para outra equipe', barrou(await mudar(lider, `departamento_equipe?id=eq.${naEquipe.dados[0].id}`, { departamento_id: criative })));
conferir('líder tira gente da própria equipe', deu(await apagar(lider, `departamento_equipe?id=eq.${naEquipe.dados[0].id}`)));

// ------------------------------------------------------------------ formulários públicos

const ip = () => `10.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`;
conferir('mensagem entra', deu(await enviar('mensagem', { nome: 'Teste Regras', email: 'a@b.com', telefone: '', assunto: 'oracao', mensagem: 'Orem por mim', site: '' }, null, ip())));
conferir('mensagem para conselheiros entra', deu(await enviar('mensagem', { nome: 'Teste Regras', email: 'a@b.com', assunto: 'conselheiros', mensagem: 'Preciso conversar', site: '' }, null, ip())));
const semNome = await enviar('mensagem', { nome: '', email: 'a@b.com', mensagem: 'x' }, null, ip());
conferir('mensagem sem nome volta com aviso claro', semNome.dados?.code === 'P0001' && /nome/.test(semNome.dados.message), JSON.stringify(semNome));
conferir('e-mail torto volta com aviso', (await enviar('mensagem', { nome: 'x', email: 'abc', mensagem: 'x' }, null, ip())).dados?.code === 'P0001');
const robo = await enviar('mensagem', { nome: 'Robô Regras', email: 'a@b.com', mensagem: 'spam', site: 'http://spam' }, null, ip());
conferir('robô acha que deu certo, mas nada é gravado', deu(robo) && (await servico('GET', '/rest/v1/mensagens?nome=eq.Robô Regras')).dados.length === 0);
conferir('testemunho sem autorização não entra', barrou(await enviar('testemunho', { nome: 'x', texto: 'y'.repeat(30), autorizo: false }, null, ip())));
conferir('testemunho entra como pendente', deu(await enviar('testemunho', { nome: 'Teste Regras', titulo: '', texto: 'Deus fez uma grande obra na minha vida.', contato: '13 9999', congregacao_id: '', autorizo: true, site: '' }, null, ip())) && (await servico('GET', '/rest/v1/testemunhos?nome=eq.Teste Regras')).dados[0]?.situacao === 'pendente');
conferir('ideia entra', deu(await enviar('ideia', { nome: 'Teste Regras', titulo: 'Uma ideia', texto: '', contato: '13 9999' }, null, ip())));
conferir('pergunta anônima entra', deu(await enviar('pergunta', { estudo: 'Quem é você', mensagem: 'Teste Regras?' }, null, ip())));
const proximo = (await servico('GET', `/rest/v1/eventos?publicado=is.true&inicio=gt.${new Date().toISOString()}&limit=1`)).dados[0];
const passado = (await servico('GET', `/rest/v1/eventos?publicado=is.true&inicio=lt.2026-06-01&limit=1`)).dados[0];
conferir('presença entra', deu(await enviar('presenca', { evento_id: proximo.id, nome: 'Teste Regras', congregacao_id: '', pessoas: '999999999999' }, null, ip())));
conferir('presença com número absurdo é limitada', (await servico('GET', '/rest/v1/evento_presencas?nome=eq.Teste Regras')).dados[0]?.pessoas === 50);
conferir('presença em evento passado não entra', barrou(await enviar('presenca', { evento_id: passado.id, nome: 'x', pessoas: '1' }, null, ip())));
conferir('presença em rascunho não entra', barrou(await enviar('presenca', { evento_id: evento.dados[0].id, nome: 'x', pessoas: '1' }, null, ip())));
conferir('tipo desconhecido não entra', barrou(await enviar('qualquer', { nome: 'x' }, null, ip())));
conferir('pedido de acesso entra', deu(await enviar('acesso', { nome: 'Teste Regras', email: 'Novo@Regras.local', telefone: '', congregacao_id: '', mensagem: '' }, null, ip())));
conferir('segundo pedido igual não duplica', deu(await enviar('acesso', { nome: 'Outro nome', email: 'novo@regras.local' }, null, ip())) && (await servico('GET', '/rest/v1/solicitacoes_acesso?email=eq.novo@regras.local')).dados.length === 1);
conferir('senha esquecida de e-mail desconhecido responde igual', deu(await enviar('senha', { email: 'ninguem@regras.local' }, null, ip())) && (await servico('GET', '/rest/v1/solicitacoes_acesso?email=eq.ninguem@regras.local')).dados.length === 0);
conferir('senha esquecida de quem tem conta vira pedido', deu(await enviar('senha', { email: membro.email }, null, ip())) && (await servico('GET', `/rest/v1/solicitacoes_acesso?email=eq.${membro.email}&tipo=eq.senha`)).dados.length === 1);
const mesmo = ip();
let barrado = false;
for (let i = 0; i < 12; i += 1) barrado = barrou(await enviar('mensagem', { nome: 'Teste Regras', email: 'a@b.com', mensagem: 'x' }, null, mesmo));
conferir('muitos envios seguidos são barrados', barrado);

conferir('líder lê os pedidos de oração', (await quantos(lider, 'mensagens?assunto=eq.oracao')) > 0);
conferir('líder não lê conversa de conselheiros', (await quantos(lider, 'mensagens?assunto=eq.conselheiros')) === 0);
conferir('líder não apaga mensagem (só vê)', barrou(await apagar(lider, 'mensagens?nome=eq.Teste Regras')));
conferir('admin lê conversa de conselheiros', (await quantos(admin, 'mensagens?assunto=eq.conselheiros')) > 0);
await servico('POST', '/rest/v1/departamento_equipe', { departamento_id: conselheiros, integrante_id: equipeAdore, funcao: 'Teste' });
conferir('quem é da equipe de Conselheiros lê a conversa reservada', (await quantos(lider, 'mensagens?assunto=eq.conselheiros')) > 0);
await servico('DELETE', `/rest/v1/departamento_equipe?departamento_id=eq.${conselheiros}&integrante_id=eq.${equipeAdore}`);

// Ideias e testemunhos
const ideia = (await servico('GET', '/rest/v1/ideias?nome=eq.Teste Regras')).dados[0];
conferir('integrante não vê ideia dos outros com contato', (await quantos(membro, 'ideias')) === 0);
conferir('integrante envia ideia e vê a própria', deu(await enviar('ideia', { nome: 'Ivo', titulo: 'Ideia do Ivo' }, membro, ip())) && (await quantos(membro, 'ideias')) === 1);
await mudar(lider, `ideias?id=eq.${ideia.id}`, { publica: true, situacao: 'aprovada' });
conferir('ideia aprovada aparece sem contato', (await rpc(membro, 'ideias_publicas')).dados.some((i) => i.id === ideia.id && !('contato' in i)));
const testemunho = (await servico('GET', '/rest/v1/testemunhos?nome=eq.Teste Regras')).dados[0];
await mudar(lider, `testemunhos?id=eq.${testemunho.id}`, { situacao: 'publicado' });
const doSite = (await rpc(null, 'conteudo_do_site')).dados;
conferir('testemunho publicado sai no site sem contato', doSite.testemunhos.some((t) => t.id === testemunho.id && t.publicado_em && !('contato' in t)));
conferir('ideia pública sai no site sem contato', doSite.ideias.some((i) => i.id === ideia.id && !('contato' in i) && !('perfil_id' in i)));

// ------------------------------------------------------------------ avisos, escalas, grupos, materiais

await criar(lider, 'avisos', { titulo: 'Regras líderes', visibilidade: 'lideres' });
await criar(lider, 'avisos', { titulo: 'Regras vencido', expira_em: '2020-01-01T00:00:00Z' });
await criar(lider, 'avisos', { titulo: 'Regras adore', departamento_id: adore });
await criar(lider, 'avisos', { titulo: 'Regras site', visibilidade: 'site' });
const avisosDoMembro = (await lista(membro, 'avisos?titulo=like.Regras*')).map((a) => a.titulo).sort();
conferir('integrante vê só os avisos dele', avisosDoMembro.join() === 'Regras site', avisosDoMembro.join());
const avisosDoSite = (await rpc(null, 'conteudo_do_site')).dados.avisos.map((a) => a.titulo);
conferir('site mostra só avisos abertos', avisosDoSite.join() === 'Regras site', avisosDoSite.join());

const escala = (await criar(lider, 'escalas', { titulo: 'Regras', inicio: '2030-01-01T00:00:00Z' })).dados[0];
const meuIntegrante = (await rpc(membro, 'meu_acesso')).dados.perfil.integrante_id;
const item = (await criar(lider, 'escala_itens', { escala_id: escala.id, integrante_id: meuIntegrante, funcao: 'Recepção' })).dados[0];
const deOutro = (await criar(lider, 'escala_itens', { escala_id: escala.id, integrante_id: equipeAdore, funcao: 'Voz' })).dados[0];
conferir('integrante conta a escala pendente', (await rpc(membro, 'resumo_do_painel')).dados.escalas === 1);
conferir('integrante confirma a própria escala', deu(await rpc(membro, 'responder_escala', { p_item: item.id, p_resposta: 'confirmado' })) && (await lista(membro, `escala_itens?id=eq.${item.id}`))[0].resposta === 'confirmado');
conferir('integrante não responde pelos outros', barrou(await rpc(membro, 'responder_escala', { p_item: deOutro.id, p_resposta: 'confirmado' })));
conferir('integrante não edita a escala', barrou(await mudar(membro, `escala_itens?id=eq.${item.id}`, { funcao: 'x' })));

const [aberto, fechado] = [(await servico('GET', '/rest/v1/grupos?aberto=is.true&limit=1')).dados[0], (await servico('GET', '/rest/v1/grupos?aberto=is.false&limit=1')).dados[0]];
conferir('integrante vê grupo aberto e não vê o fechado', (await quantos(membro, `grupos?id=eq.${aberto.id}`)) === 1 && (await quantos(membro, `grupos?id=eq.${fechado.id}`)) === 0);
conferir('integrante não escreve antes de entrar', barrou(await criar(membro, 'grupo_posts', { grupo_id: aberto.id, autor_id: membro.id, texto: 'oi' })));
conferir('integrante entra no grupo aberto', deu(await criar(membro, 'grupo_membros', { grupo_id: aberto.id, perfil_id: membro.id })));
conferir('integrante não entra no fechado', barrou(await criar(membro, 'grupo_membros', { grupo_id: fechado.id, perfil_id: membro.id })));
conferir('integrante não entra como moderador', barrou(await criar(outro, 'grupo_membros', { grupo_id: aberto.id, perfil_id: outro.id, moderador: true })));
conferir('integrante não põe outra pessoa', barrou(await criar(membro, 'grupo_membros', { grupo_id: aberto.id, perfil_id: outro.id })));
const post = await criar(membro, 'grupo_posts', { grupo_id: aberto.id, autor_id: membro.id, texto: 'Paz!', fixado: true, autor_nome: 'Falso' });
conferir('integrante escreve, sem fixar nem trocar o nome', deu(post) && post.dados[0].fixado === false && post.dados[0].autor_nome === 'ivo-integrante', JSON.stringify(post));
conferir('integrante não escreve como outra pessoa', barrou(await criar(membro, 'grupo_posts', { grupo_id: aberto.id, autor_id: admin.id, texto: 'oi' })) || (await lista(admin, 'grupo_posts?texto=eq.oi')).every((x) => x.autor_id === membro.id));
conferir('outro integrante lê o mural aberto, mas não apaga', (await quantos(outro, `grupo_posts?id=eq.${post.dados[0].id}`)) === 1 && barrou(await apagar(outro, `grupo_posts?id=eq.${post.dados[0].id}`)));
conferir('líder fixa o recado', (await mudar(lider, `grupo_posts?id=eq.${post.dados[0].id}`, { fixado: true })).dados[0]?.fixado === true);
conferir('dono edita o próprio recado', deu(await mudar(membro, `grupo_posts?id=eq.${post.dados[0].id}`, { texto: 'Paz a todos!' })));

await criar(admin, 'materiais', { titulo: 'Regras admin', nivel_minimo: 'admin', url: 'https://exemplo.com' });
await criar(lider, 'materiais', { titulo: 'Regras lider', nivel_minimo: 'lider', url: 'https://exemplo.com' });
await criar(lider, 'materiais', { titulo: 'Regras todos', url: 'https://exemplo.com' });
await criar(lider, 'materiais', { titulo: 'Regras adore', departamento_id: adore, url: 'https://exemplo.com' });
const m1 = (await lista(membro, 'materiais?titulo=like.Regras*')).map((x) => x.titulo).join();
const m2 = (await lista(lider, 'materiais?titulo=like.Regras*&order=titulo')).map((x) => x.titulo).join();
conferir('integrante vê só material de integrante', m1 === 'Regras todos', m1);
conferir('líder não vê material da administração', m2 === 'Regras adore,Regras lider,Regras todos', m2);
conferir('líder não cria material da administração', barrou(await criar(lider, 'materiais', { titulo: 'x', nivel_minimo: 'admin' })));

// ------------------------------------------------------------------ arquivos

const subir = (p, pasta, nome, tipo = 'image/png') => fetch(`${SUPABASE_URL}/storage/v1/object/${pasta}/${nome}`, { method: 'POST', headers: { apikey: SUPABASE_CHAVE, ...(p ? { authorization: `Bearer ${p.token}` } : {}), 'content-type': tipo }, body: new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]) });
const baixar = (p, pasta, nome) => fetch(`${SUPABASE_URL}/storage/v1/object/${pasta}/${nome}`, { headers: { apikey: SUPABASE_CHAVE, ...(p ? { authorization: `Bearer ${p.token}` } : {}) } });
const selo = Date.now();
conferir('visitante não envia arquivo', !(await subir(null, 'midia', `regras/${selo}-v.png`)).ok);
conferir('integrante não envia imagem', !(await subir(membro, 'midia', `regras/${selo}-i.png`)).ok);
conferir('conta com senha provisória não envia', !(await subir(provisoria, 'midia', `regras/${selo}-p.png`)).ok);
conferir('líder envia imagem', (await subir(lider, 'midia', `regras/${selo}-l.png`)).ok);
conferir('imagem enviada abre para todo mundo', (await fetch(`${SUPABASE_URL}/storage/v1/object/public/midia/regras/${selo}-l.png`)).ok);
conferir('página HTML não entra na pasta pública', !(await subir(admin, 'midia', `regras/${selo}.html`, 'text/html')).ok);
conferir('admin envia material reservado', (await subir(admin, 'materiais', `regras/${selo}.pdf`, 'application/pdf')).ok);
await criar(admin, 'materiais', { titulo: 'Regras arquivo admin', nivel_minimo: 'admin', arquivo: `regras/${selo}.pdf` });
conferir('admin baixa o material reservado', (await baixar(admin, 'authenticated/materiais', `regras/${selo}.pdf`)).ok);
conferir('líder não baixa o material da administração', !(await baixar(lider, 'authenticated/materiais', `regras/${selo}.pdf`)).ok);
conferir('visitante não baixa material', !(await baixar(null, 'public/materiais', `regras/${selo}.pdf`)).ok);
await mudar(admin, 'materiais?titulo=eq.Regras arquivo admin', { nivel_minimo: 'integrante' });
conferir('liberado para integrantes, o integrante baixa', (await baixar(membro, 'authenticated/materiais', `regras/${selo}.pdf`)).ok);

// ------------------------------------------------------------------ admin, histórico e desfazer

conferir('admin vê todos os perfis', (await quantos(admin, 'perfis')) >= 7);
conferir('admin muda o tipo de acesso', deu(await mudar(admin, `perfis?id=eq.${outro.id}`, { papel: 'lider' })));
conferir('página do sistema não é excluída', barrou(await apagar(admin, 'paginas?slug=eq.eventos')));
conferir('endereço reservado não vira página', barrou(await criar(admin, 'paginas', { slug: 'painel', titulo: 'x' })));
const album = (await servico('GET', '/rest/v1/albuns?slug=eq.imersao-2025&select=id,album_fotos(id)')).dados[0];
conferir('admin exclui um álbum', deu(await apagar(admin, `albuns?id=eq.${album.id}`)) && (await quantos(admin, `album_fotos?album_id=eq.${album.id}`)) === 0);
const registro = (await lista(admin, `auditoria?tabela=eq.albuns&acao=eq.excluiu&order=id.desc&limit=1`))[0];
conferir('o histórico diz quem excluiu', registro?.quem === admin.id && registro.resumo !== '', JSON.stringify(registro));
conferir('líder não desfaz', barrou(await rpc(lider, 'desfazer', { p_id: registro.id })));
const volta = await rpc(admin, 'desfazer', { p_id: registro.id });
conferir('desfazer traz o álbum com todas as fotos', deu(volta) && (await quantos(admin, `album_fotos?album_id=eq.${album.id}`)) === album.album_fotos.length, JSON.stringify(volta));
conferir('não desfaz duas vezes', barrou(await rpc(admin, 'desfazer', { p_id: registro.id })));
const antes = (await lista(admin, 'congregacoes?slug=eq.quietude'))[0];
await mudar(admin, `congregacoes?id=eq.${antes.id}`, { nome: 'Outro nome', lat: null });
const edicao = (await lista(admin, `auditoria?tabela=eq.congregacoes&acao=eq.alterou&order=id.desc&limit=1`))[0];
await rpc(admin, 'desfazer', { p_id: edicao.id });
const depois = (await lista(admin, `congregacoes?id=eq.${antes.id}`))[0];
conferir('desfazer devolve os valores de antes', depois.nome === antes.nome && depois.lat === antes.lat, JSON.stringify(depois));

// Aniversariantes
const aniversario = await criar(admin, 'aniversariantes', { nome: 'Regras Aniversário', dia: 29, mes: 2, congregacao_id: antes.id });
const doAniversario = `aniversariantes?id=eq.${aniversario.dados[0]?.id}`;
const aniversariosNoSite = async () => (await rpc(null, 'conteudo_do_site')).dados.aniversariantes.filter((x) => x.nome === 'Regras Aniversário').length;
conferir('admin cria aniversariante, até de 29 de fevereiro', deu(aniversario), JSON.stringify(aniversario));
for (const [dia, mes] of [[30, 2], [31, 4], [0, 1], [32, 1], [1, 13]]) conferir(`${dia}/${mes} não entra como aniversário`, barrou(await criar(admin, 'aniversariantes', { nome: 'x', dia, mes })));
conferir('aniversariante sai no site', (await aniversariosNoSite()) === 1);
for (const p of [lider, membro]) conferir(`${p.nome} não muda nem exclui aniversariante`, barrou(await mudar(p, doAniversario, { dia: 1 })) && barrou(await apagar(p, doAniversario)));
await mudar(admin, doAniversario, { publicado: false });
conferir('aniversariante escondido não sai no site nem para quem não edita', (await aniversariosNoSite()) === 0 && (await quantos(lider, doAniversario)) === 0 && (await quantos(admin, doAniversario)) === 1);
await servico('PATCH', '/rest/v1/permissoes?papel=eq.lider&modulo=eq.aniversariantes', { nivel: 2 });
conferir('líder com permissão edita os aniversariantes', deu(await mudar(lider, doAniversario, { dia: 28, publicado: true })) && (await aniversariosNoSite()) === 1);
await servico('PATCH', '/rest/v1/permissoes?papel=eq.lider&modulo=eq.aniversariantes', { nivel: 0 });
conferir('o endereço dos aniversariantes não vira outra página', barrou(await criar(admin, 'paginas', { slug: 'aniversariantes', titulo: 'x' })));

// Arrastar para mudar a ordem
const fila = async () => (await servico('GET', '/rest/v1/versiculos?select=id&order=ordem,criado_em')).dados.map((v) => v.id);
const original = await fila();
const invertida = [...original].reverse();
await rpc(membro, 'ordenar', { p_tabela: 'versiculos', p_ids: invertida });
conferir('integrante não muda a ordem', (await fila()).join() === original.join());
conferir('visitante não chama a função de ordem', barrou(await rpc(null, 'ordenar', { p_tabela: 'versiculos', p_ids: invertida })));
conferir('líder com nível de edição muda a ordem', (await rpc(lider, 'ordenar', { p_tabela: 'versiculos', p_ids: invertida })).status < 300 && (await fila()).join() === invertida.join());
const daOrdem = (await lista(admin, 'auditoria?tabela=eq.versiculos&acao=eq.alterou&order=id.desc&limit=1'))[0];
conferir('mudar a ordem é uma ação só no histórico', (await quantos(admin, `auditoria?lote=eq.${daOrdem.lote}`)) > 1);
conferir('desfazer devolve a ordem inteira', deu(await rpc(admin, 'desfazer', { p_id: daOrdem.id })) && (await fila()).join() === original.join());
conferir('só as listas com ordem aceitam ser ordenadas', barrou(await rpc(admin, 'ordenar', { p_tabela: 'perfis', p_ids: [admin.id] })));

const versao1 = (await rpc(null, 'versao_do_site')).dados;
await mudar(admin, `congregacoes?id=eq.${antes.id}`, { ordem: antes.ordem });
conferir('a versão muda a cada edição', (await rpc(null, 'versao_do_site')).dados !== versao1);

const admins = (await servico('GET', '/rest/v1/perfis?papel=eq.admin&status=eq.ativo&select=id')).dados.filter((a) => a.id !== admin.id);
for (const a of admins) await servico('PATCH', `/rest/v1/perfis?id=eq.${a.id}`, { papel: 'lider' });
conferir('o último admin não sai do cargo', barrou(await mudar(admin, `perfis?id=eq.${admin.id}`, { papel: 'lider' })));
conferir('o último admin não é excluído', (await servico('DELETE', `/auth/v1/admin/users/${admin.id}`)).status >= 400);
for (const a of admins) await servico('PATCH', `/rest/v1/perfis?id=eq.${a.id}`, { papel: 'admin' });

// Trocar a senha provisória libera a conta
await chamar('PUT', '/auth/v1/user', { token: provisoria.token, corpo: { password: 'Outra-senha-2' } });
conferir('trocar a senha provisória libera o acesso', (await rpc(provisoria, 'meu_acesso')).dados.perfil.precisa_trocar_senha === false && (await quantos(provisoria, 'perfis')) > 1);

// ------------------------------------------------------------------ limpeza

for (const [t, f] of [['aniversariantes', 'nome=eq.Regras Aniversário'], ['mensagens', 'nome=eq.Teste Regras'], ['mensagens', 'mensagem=eq.Teste%20Regras%3F'], ['testemunhos', 'nome=eq.Teste Regras'], ['ideias', 'titulo=in.("Uma ideia","Ideia do Ivo")'], ['evento_presencas', 'nome=eq.Teste Regras'], ['solicitacoes_acesso', 'email=like.*regras.local'], ['avisos', 'titulo=like.Regras*'], ['escalas', 'titulo=eq.Regras'], ['materiais', 'titulo=like.Regras*'], ['eventos', 'slug=eq.teste-lider']])
  await servico('DELETE', `/rest/v1/${t}?${f}`);
for (const p of [admin, lider, membro, outro, pendente, bloqueado, provisoria]) await servico('DELETE', `/auth/v1/admin/users/${p.id}`);

console.log(`${feitos - falhas} de ${feitos} regras conferidas${falhas ? `, ${falhas} com falha` : ''}.`);
process.exit(falhas ? 1 : 0);
