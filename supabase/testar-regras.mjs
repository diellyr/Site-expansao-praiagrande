// Confere as regras de acesso com pessoas de verdade (de cada tipo) em uma cópia LOCAL do banco.
//
//   npx supabase start && SUPABASE_URL=... SUPABASE_CHAVE=... SERVICO=... node supabase/testar-regras.mjs
//
// Cria e apaga contas de teste: por segurança, só roda em localhost. A função "usuarios" precisa estar no ar (npx supabase start já liga).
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
const contas = (p, acao, dados, ip) => chamar('POST', '/functions/v1/usuarios', { token: p?.token, corpo: { acao, ...dados }, cabecalhos: ip ? { 'cf-connecting-ip': ip } : {} });
const deu = (r) => r.status < 300 && (!Array.isArray(r.dados) || r.dados.length > 0);
const barrou = (r) => r.status >= 400 || (Array.isArray(r.dados) && r.dados.length === 0);

// ------------------------------------------------------------------ preparo

const integrantes = (await servico('GET', '/rest/v1/integrantes?select=id,nome&order=nome&limit=6')).dados;
const departamentos = (await servico('GET', '/rest/v1/departamentos?select=id,slug,nome,ordem')).dados;
const adore = departamentos.find((d) => d.slug === 'adore').id;
const criative = departamentos.find((d) => d.slug === 'criative').id;
const conselheiros = departamentos.find((d) => d.slug === 'conselheiros').id;
const equipeAdore = (await servico('GET', `/rest/v1/departamento_equipe?departamento_id=eq.${adore}&lider=is.true&select=integrante_id`)).dados[0].integrante_id;

const admin = await pessoa('ana-admin', 'admin');
const lia = await pessoa('lia-adore', adore);
const davi = await pessoa('davi-criative', criative);
const sara = await pessoa('sara-conselheiros', conselheiros);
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
conferir('integrante não vê contas esperando', (await rpc(membro, 'resumo_do_painel')).dados.contas === 0);
conferir('integrante vê os eventos', (await quantos(membro, 'eventos?limit=3')) === 3);
conferir('integrante vê as pessoas sem e-mail', (await rpc(membro, 'pessoas')).dados.every((x) => x.nome && !('email' in x) && !('telefone' in x)));

// ------------------------------------------------------------------ funções: uma por departamento

const niveisDe = async (papel) => Object.fromEntries((await servico('GET', `/rest/v1/permissoes?papel=eq.${papel}&select=modulo,nivel&order=modulo`)).dados.map((x) => [x.modulo, x.nivel]));
/** O que um administrador faz na tela Permissões. */
const liberar = (papel, niveis) => Promise.all(Object.entries(niveis).map(([modulo, nivel]) => mudar(admin, `permissoes?id=eq.${papel}:${modulo}`, { nivel })));
const doIntegrante = await niveisDe('integrante');
for (const d of departamentos) {
  const esperado = { ...doIntegrante, departamentos: 1, ...(d.slug === 'conselheiros' ? { mensagens: 1 } : {}) };
  conferir(`${d.nome} começa com o acesso de integrante e a própria página`, JSON.stringify(await niveisDe(d.id)) === JSON.stringify(esperado), JSON.stringify(await niveisDe(d.id)));
}
conferir('administrador não entra na tabela de permissões', barrou(await servico('POST', '/rest/v1/permissoes', { papel: 'admin', modulo: 'eventos', nivel: 0 })));
conferir('função que não existe não é aceita', barrou(await mudar(admin, `perfis?id=eq.${outro.id}`, { papel: 'lider' })) && barrou(await mudar(admin, `perfis?id=eq.${outro.id}`, { papel: '00000000-0000-4000-8000-000000000000' })));

const acessoDaLia = (await rpc(lia, 'meu_acesso')).dados;
conferir('quem tem a função do departamento cuida dele, mesmo sem ficha na equipe', acessoDaLia.departamentos.length === 1 && acessoDaLia.departamentos[0].id === adore && acessoDaLia.departamentos[0].cuida === true, JSON.stringify(acessoDaLia.departamentos));
conferir('função do departamento só vê as próprias permissões', (await lista(lia, 'permissoes')).every((x) => x.papel === adore));
conferir('função do departamento edita a própria página', deu(await mudar(lia, `departamentos?id=eq.${adore}`, { lema: 'O louvor da mocidade' })));
conferir('função do departamento não edita outra página', barrou(await mudar(lia, `departamentos?id=eq.${criative}`, { lema: 'x' })));
const naEquipe = await criar(lia, 'departamento_equipe', { departamento_id: adore, nome: 'Teste', funcao: 'Voz' });
conferir('função do departamento põe gente na própria equipe', deu(naEquipe), JSON.stringify(naEquipe));
conferir('função do departamento não põe gente em outra equipe', barrou(await criar(lia, 'departamento_equipe', { departamento_id: criative, nome: 'Teste' })));
conferir('função do departamento não leva a pessoa para outra equipe', barrou(await mudar(lia, `departamento_equipe?id=eq.${naEquipe.dados[0].id}`, { departamento_id: criative })));
conferir('função do departamento tira gente da própria equipe', deu(await apagar(lia, `departamento_equipe?id=eq.${naEquipe.dados[0].id}`)));
await servico('PATCH', `/rest/v1/departamentos?id=eq.${adore}`, { publicado: false });
conferir('departamento fora do site: quem cuida continua vendo e editando, os outros não veem', deu(await mudar(lia, `departamentos?id=eq.${adore}`, { lema: 'O louvor' })) && (await quantos(membro, `departamentos?id=eq.${adore}`)) === 0);
await servico('PATCH', `/rest/v1/departamentos?id=eq.${adore}`, { publicado: true });

const eventoDe = (p, slug) => criar(p, 'eventos', { slug, titulo: 'Teste da função', inicio: '2030-01-01T22:00:00Z', publicado: false });
conferir('sem permissão, a função do departamento não cria evento', barrou(await eventoDe(lia, 'teste-adore')));
conferir('função do departamento não muda permissões', barrou(await mudar(lia, `permissoes?id=eq.${adore}:eventos`, { nivel: 2 })) && (await rpc(lia, 'copiar_permissoes', { p_de: 'integrante', p_para: criative })) && (await niveisDe(criative)).departamentos === 1);
await liberar(adore, { eventos: 2, galeria: 2, videos: 2, versiculos: 2, testemunhos: 2, avisos: 2, escalas: 2, grupos: 2, ideias: 2, mensagens: 1, materiais: 2, midias: 2 });
const evento = await eventoDe(lia, 'teste-adore');
conferir('liberado em Permissões, passa a criar evento na hora', deu(evento), JSON.stringify(evento));
conferir('a permissão de um departamento não vale para outro', barrou(await eventoDe(davi, 'teste-criative')));
conferir('integrante não vê rascunho de evento', (await quantos(membro, 'eventos?slug=eq.teste-adore')) === 0);
conferir('rascunho não sai no site', !(await rpc(null, 'conteudo_do_site')).dados.eventos.some((e) => e.slug === 'teste-adore'));
conferir('função do departamento não cria página', barrou(await criar(lia, 'paginas', { slug: 'pg-adore', titulo: 'x' })));
conferir('função do departamento não muda o menu', barrou(await mudar(lia, 'menu_itens?rotulo=eq.Eventos', { rotulo: 'x' })));
conferir('função do departamento não muda configurações', barrou(await mudar(lia, 'configuracoes?id=eq.1', { dados: {} })));
conferir('função do departamento não promove ninguém', barrou(await mudar(lia, `perfis?id=eq.${membro.id}`, { papel: 'admin' })) && barrou(await mudar(lia, `perfis?id=eq.${lia.id}`, { papel: 'admin' })));
conferir('função do departamento não vê pedidos nem contas', (await quantos(lia, 'solicitacoes_acesso')) === 0 && (await quantos(lia, 'perfis')) === 1);

await rpc(admin, 'copiar_permissoes', { p_de: adore, p_para: criative });
conferir('admin copia os acessos de uma função para outra', JSON.stringify(await niveisDe(criative)) === JSON.stringify(await niveisDe(adore)) && deu(await eventoDe(davi, 'teste-criative')));
await rpc(admin, 'copiar_permissoes', { p_de: 'integrante', p_para: criative });
await liberar(criative, { departamentos: 2 });
conferir('com Departamentos em "edita", mexe em todos', deu(await mudar(davi, `departamentos?id=eq.${adore}`, { lema: 'O louvor da mocidade' })));
await liberar(criative, { departamentos: 0 });
conferir('com Departamentos em "não acessa", nem no próprio', barrou(await mudar(davi, `departamentos?id=eq.${criative}`, { lema: 'x' })));
await liberar(criative, { departamentos: 1 });

// Departamento novo, com a função dele
const novo = (await criar(admin, 'departamentos', { slug: 'regras-novo', nome: 'Regras Novo' })).dados[0].id;
conferir('departamento novo já nasce com a função', JSON.stringify(await niveisDe(novo)) === JSON.stringify({ ...doIntegrante, departamentos: 1 }));
conferir('criar departamento é uma linha só no histórico', (await quantos(admin, `auditoria?lote=eq.${(await lista(admin, `auditoria?registro_id=eq.${novo}`))[0].lote}`)) === 1);
await liberar(novo, { avisos: 2, eventos: 0 });
await mudar(admin, `perfis?id=eq.${outro.id}`, { papel: novo });
const comGente = await apagar(admin, `departamentos?id=eq.${novo}`);
conferir('departamento com gente na função não é excluído, e o aviso explica', comGente.dados?.code === 'P0001' && /outra função/.test(comGente.dados.message), JSON.stringify(comGente));
await mudar(admin, `perfis?id=eq.${outro.id}`, { papel: 'integrante' });
conferir('sem ninguém na função, o departamento sai e leva as permissões', deu(await apagar(admin, `departamentos?id=eq.${novo}`)) && Object.keys(await niveisDe(novo)).length === 0);
const saida = (await lista(admin, `auditoria?tabela=eq.departamentos&registro_id=eq.${novo}&acao=eq.excluiu`))[0];
const devolvido = await rpc(admin, 'desfazer', { p_id: saida.id });
conferir('desfazer devolve o departamento com as permissões que tinha', deu(devolvido) && JSON.stringify(await niveisDe(novo)) === JSON.stringify({ ...doIntegrante, departamentos: 1, avisos: 2, eventos: 0 }), JSON.stringify([devolvido, await niveisDe(novo)]));
await apagar(admin, `departamentos?id=eq.${novo}`);

// ------------------------------------------------------------------ contas criadas pelo site

const ip = () => `10.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`;
const cadastro = (dados, de = ip()) => contas(null, 'cadastrar', { nome: 'Teste Regras', email: 'nova@regras.local', senha: 'Minha-senha-1', telefone: '13 90000-0000', ...dados }, de);
const perfilDe = async (email) => (await servico('GET', `/rest/v1/perfis?email=eq.${email}`)).dados[0];
const daNova = await perfilDe('nova@regras.local');
if (daNova) await servico('DELETE', `/auth/v1/admin/users/${daNova.id}`);
const congregacao = (await servico('GET', '/rest/v1/congregacoes?limit=1')).dados[0].id;
const feita = await cadastro({ email: ' Nova@Regras.local ', congregacao_id: congregacao, departamento_id: criative, papel: 'admin', status: 'ativo' });
const nova = { ...(await perfilDe('nova@regras.local')) };
conferir('conta criada pelo site nasce esperando e sem função escolhida por ela', feita.status === 200 && nova.status === 'pendente' && nova.papel === 'integrante' && nova.precisa_trocar_senha === false, JSON.stringify([feita, nova]));
conferir('a resposta do cadastro não traz nada da conta', JSON.stringify(feita.dados) === '{"ok":true}');
conferir('o que a pessoa contou fica para quem aprova', nova.telefone === '13 90000-0000' && nova.congregacao_id === congregacao && nova.departamento_informado === criative);
nova.token = (await chamar('POST', '/auth/v1/token?grant_type=password', { corpo: { email: 'nova@regras.local', password: 'Minha-senha-1' } })).dados.access_token;
conferir('ela entra com a própria senha, mas não vê nada', Boolean(nova.token) && (await quantos(nova, 'eventos')) === 0 && Object.keys((await rpc(nova, 'meu_acesso')).dados.niveis).length === 0);
for (const mudanca of [{ status: 'ativo' }, { papel: criative }, { papel: 'admin' }, { departamento_informado: adore }]) conferir(`quem espera não muda ${Object.keys(mudanca)[0]}`, barrou(await mudar(nova, `perfis?id=eq.${nova.id}`, mudanca)));
conferir('admin vê que há conta esperando', (await rpc(admin, 'resumo_do_painel')).dados.contas >= 1);
conferir('admin aprova e já escolhe a função', deu(await mudar(admin, `perfis?id=eq.${nova.id}`, { status: 'ativo', papel: criative })) && (await quantos(nova, 'eventos?limit=3')) === 3 && deu(await mudar(nova, `departamentos?id=eq.${criative}`, { ordem: departamentos.find((d) => d.id === criative).ordem })));
for (const [caso, dados, aviso] of [['e-mail repetido', {}, /Já existe/], ['senha curta', { email: 'b@regras.local', senha: 'abc1' }, /8 caracteres/], ['senha sem número', { email: 'b@regras.local', senha: 'abcdefghij' }, /números/], ['senha longa demais', { email: 'b@regras.local', senha: `a1${'ç'.repeat(40)}` }, /longa/], ['sem nome', { email: 'b@regras.local', nome: ' ' }, /nome/], ['e-mail torto', { email: 'b@regras' }, /e-mail/], ['sem WhatsApp', { email: 'b@regras.local', telefone: '' }, /WhatsApp/]]) {
  const r = await cadastro(dados);
  conferir(`cadastro com ${caso} volta com aviso claro`, r.status === 400 && aviso.test(r.dados?.erro), JSON.stringify(r));
}
conferir('cadastro de robô não cria conta', (await cadastro({ email: 'robo@regras.local', site: 'http://spam' })).status === 200 && !(await perfilDe('robo@regras.local')));
const wifi = ip();
let cheio;
for (let n = 0; n < 41; n += 1) cheio = await cadastro({ email: 'nova@regras.local' }, wifi);
conferir('muitos cadastros do mesmo lugar são barrados', /várias vezes/.test(cheio.dados?.erro), JSON.stringify(cheio));
for (const p of [null, membro, lia, pendente, provisoria]) {
  const quem = p?.nome ?? 'visitante';
  for (const acao of ['criar', 'nova_senha', 'trocar_email', 'excluir']) conferir(`${quem} não usa "${acao}"`, [401, 403].includes((await contas(p, acao, { id: membro.id, nome: 'x', email: 'x@regras.local', papel: 'admin' })).status));
  conferir(`${quem} não chama o limite de cadastros`, barrou(await rpc(p, 'conter_cadastro', { p_ip: 'x' })));
}
const daLista = await contas(admin, 'criar', { nome: 'Regras Convite', email: 'convite@regras.local', papel: conselheiros });
conferir('admin cria conta já com a função do departamento', daLista.status === 200 && (await perfilDe('convite@regras.local'))?.papel === conselheiros, JSON.stringify(daLista.status));
conferir('admin não cria conta com função que não existe', (await contas(admin, 'criar', { nome: 'x', email: 'x@regras.local', papel: 'lider' })).status === 400 && !(await perfilDe('x@regras.local')));
conferir('recusar apaga a conta', (await contas(admin, 'excluir', { id: nova.id })).status === 200 && !(await perfilDe('nova@regras.local')) && barrou(await chamar('POST', '/auth/v1/token?grant_type=password', { corpo: { email: 'nova@regras.local', password: 'Minha-senha-1' } })));
await contas(admin, 'excluir', { id: daLista.dados.id });

// ------------------------------------------------------------------ formulários públicos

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
conferir('senha esquecida de e-mail desconhecido responde igual', deu(await enviar('senha', { email: 'ninguem@regras.local' }, null, ip())) && (await servico('GET', '/rest/v1/solicitacoes_acesso?email=eq.ninguem@regras.local')).dados.length === 0);
conferir('senha esquecida de quem tem conta vira um pedido só', deu(await enviar('senha', { email: membro.email }, null, ip())) && deu(await enviar('senha', { email: membro.email.toUpperCase() }, null, ip())) && (await servico('GET', `/rest/v1/solicitacoes_acesso?email=eq.${membro.email}&tipo=eq.senha`)).dados.length === 1);
const mesmo = ip();
let barrado = false;
for (let i = 0; i < 12; i += 1) barrado = barrou(await enviar('mensagem', { nome: 'Teste Regras', email: 'a@b.com', mensagem: 'x' }, null, mesmo));
conferir('muitos envios seguidos são barrados', barrado);

conferir('função com Mensagens em "vê" lê os pedidos de oração', (await quantos(lia, 'mensagens?assunto=eq.oracao')) > 0);
conferir('mas não lê conversa de conselheiros', (await quantos(lia, 'mensagens?assunto=eq.conselheiros')) === 0);
conferir('nem apaga mensagem (só vê)', barrou(await apagar(lia, 'mensagens?nome=eq.Teste Regras')));
conferir('admin lê conversa de conselheiros', (await quantos(admin, 'mensagens?assunto=eq.conselheiros')) > 0);
conferir('a função Conselheiros lê a conversa reservada', (await quantos(sara, 'mensagens?assunto=eq.conselheiros')) > 0);
await servico('PATCH', `/rest/v1/perfis?id=eq.${lia.id}`, { integrante_id: equipeAdore });
await servico('POST', '/rest/v1/departamento_equipe', { departamento_id: conselheiros, integrante_id: equipeAdore, funcao: 'Teste' });
conferir('quem está na equipe de Conselheiros pela ficha também lê', (await quantos(lia, 'mensagens?assunto=eq.conselheiros')) > 0);
await servico('DELETE', `/rest/v1/departamento_equipe?departamento_id=eq.${conselheiros}&integrante_id=eq.${equipeAdore}`);

// Ideias e testemunhos
const ideia = (await servico('GET', '/rest/v1/ideias?nome=eq.Teste Regras')).dados[0];
conferir('integrante não vê ideia dos outros com contato', (await quantos(membro, 'ideias')) === 0);
conferir('integrante envia ideia e vê a própria', deu(await enviar('ideia', { nome: 'Ivo', titulo: 'Ideia do Ivo' }, membro, ip())) && (await quantos(membro, 'ideias')) === 1);
await mudar(lia, `ideias?id=eq.${ideia.id}`, { publica: true, situacao: 'aprovada' });
conferir('ideia aprovada aparece sem contato', (await rpc(membro, 'ideias_publicas')).dados.some((i) => i.id === ideia.id && !('contato' in i)));
const testemunho = (await servico('GET', '/rest/v1/testemunhos?nome=eq.Teste Regras')).dados[0];
await mudar(lia, `testemunhos?id=eq.${testemunho.id}`, { situacao: 'publicado' });
const doSite = (await rpc(null, 'conteudo_do_site')).dados;
conferir('testemunho publicado sai no site sem contato', doSite.testemunhos.some((t) => t.id === testemunho.id && t.publicado_em && !('contato' in t)));
conferir('ideia pública sai no site sem contato', doSite.ideias.some((i) => i.id === ideia.id && !('contato' in i) && !('perfil_id' in i)));

// ------------------------------------------------------------------ avisos, escalas, grupos, materiais

await criar(lia, 'avisos', { titulo: 'Regras departamentos', visibilidade: 'departamentos' });
await criar(lia, 'avisos', { titulo: 'Regras criative', departamento_id: criative });
await criar(lia, 'avisos', { titulo: 'Regras vencido', expira_em: '2020-01-01T00:00:00Z' });
await criar(lia, 'avisos', { titulo: 'Regras adore', departamento_id: adore });
await criar(lia, 'avisos', { titulo: 'Regras site', visibilidade: 'site' });
const avisosDoMembro = (await lista(membro, 'avisos?titulo=like.Regras*')).map((a) => a.titulo).sort();
conferir('integrante vê só os avisos dele', avisosDoMembro.join() === 'Regras site', avisosDoMembro.join());
const avisosDoDavi = (await lista(davi, 'avisos?titulo=like.Regras*')).map((a) => a.titulo).sort();
conferir('função do departamento vê os avisos dos departamentos e os do seu', avisosDoDavi.join() === 'Regras criative,Regras departamentos,Regras site', avisosDoDavi.join());
const avisosDoSite = (await rpc(null, 'conteudo_do_site')).dados.avisos.map((a) => a.titulo);
conferir('site mostra só avisos abertos', avisosDoSite.join() === 'Regras site', avisosDoSite.join());

const escala = (await criar(lia, 'escalas', { titulo: 'Regras', inicio: '2030-01-01T00:00:00Z' })).dados[0];
const meuIntegrante = (await rpc(membro, 'meu_acesso')).dados.perfil.integrante_id;
const item = (await criar(lia, 'escala_itens', { escala_id: escala.id, integrante_id: meuIntegrante, funcao: 'Recepção' })).dados[0];
const deOutro = (await criar(lia, 'escala_itens', { escala_id: escala.id, integrante_id: equipeAdore, funcao: 'Voz' })).dados[0];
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
conferir('quem edita os grupos fixa o recado', (await mudar(lia, `grupo_posts?id=eq.${post.dados[0].id}`, { fixado: true })).dados[0]?.fixado === true);
conferir('dono edita o próprio recado', deu(await mudar(membro, `grupo_posts?id=eq.${post.dados[0].id}`, { texto: 'Paz a todos!' })));

await criar(admin, 'materiais', { titulo: 'Regras admin', nivel_minimo: 'admin', url: 'https://exemplo.com' });
await criar(lia, 'materiais', { titulo: 'Regras departamentos', nivel_minimo: 'departamento', url: 'https://exemplo.com' });
await criar(lia, 'materiais', { titulo: 'Regras todos', url: 'https://exemplo.com' });
await criar(lia, 'materiais', { titulo: 'Regras adore', departamento_id: adore, url: 'https://exemplo.com' });
await criar(admin, 'materiais', { titulo: 'Regras conselheiros', departamento_id: conselheiros, url: 'https://exemplo.com' });
const m1 = (await lista(membro, 'materiais?titulo=like.Regras*')).map((x) => x.titulo).join();
const m2 = (await lista(lia, 'materiais?titulo=like.Regras*&order=titulo')).map((x) => x.titulo).join();
const m3 = (await lista(sara, 'materiais?titulo=like.Regras*&order=titulo')).map((x) => x.titulo).join();
conferir('integrante vê só material de integrante', m1 === 'Regras todos', m1);
conferir('quem edita materiais não vê os da administração nem os de outro departamento', m2 === 'Regras adore,Regras departamentos,Regras todos', m2);
conferir('a função Conselheiros vê o material dos Conselheiros', m3 === 'Regras conselheiros,Regras departamentos,Regras todos', m3);
conferir('quem edita materiais não cria para a administração nem para outro departamento', barrou(await criar(lia, 'materiais', { titulo: 'x', nivel_minimo: 'admin' })) && barrou(await criar(lia, 'materiais', { titulo: 'x', departamento_id: conselheiros })));

// ------------------------------------------------------------------ arquivos

const subir = (p, pasta, nome, tipo = 'image/png') => fetch(`${SUPABASE_URL}/storage/v1/object/${pasta}/${nome}`, { method: 'POST', headers: { apikey: SUPABASE_CHAVE, ...(p ? { authorization: `Bearer ${p.token}` } : {}), 'content-type': tipo }, body: new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]) });
const baixar = (p, pasta, nome) => fetch(`${SUPABASE_URL}/storage/v1/object/${pasta}/${nome}`, { headers: { apikey: SUPABASE_CHAVE, ...(p ? { authorization: `Bearer ${p.token}` } : {}) } });
const selo = Date.now();
conferir('visitante não envia arquivo', !(await subir(null, 'midia', `regras/${selo}-v.png`)).ok);
conferir('integrante não envia imagem', !(await subir(membro, 'midia', `regras/${selo}-i.png`)).ok);
conferir('conta com senha provisória não envia', !(await subir(provisoria, 'midia', `regras/${selo}-p.png`)).ok);
conferir('função com a biblioteca liberada envia imagem', (await subir(lia, 'midia', `regras/${selo}-l.png`)).ok);
conferir('imagem enviada abre para todo mundo', (await fetch(`${SUPABASE_URL}/storage/v1/object/public/midia/regras/${selo}-l.png`)).ok);
conferir('página HTML não entra na pasta pública', !(await subir(admin, 'midia', `regras/${selo}.html`, 'text/html')).ok);
conferir('admin envia material reservado', (await subir(admin, 'materiais', `regras/${selo}.pdf`, 'application/pdf')).ok);
await criar(admin, 'materiais', { titulo: 'Regras arquivo admin', nivel_minimo: 'admin', arquivo: `regras/${selo}.pdf` });
conferir('admin baixa o material reservado', (await baixar(admin, 'authenticated/materiais', `regras/${selo}.pdf`)).ok);
conferir('função do departamento não baixa o material da administração', !(await baixar(lia, 'authenticated/materiais', `regras/${selo}.pdf`)).ok);
conferir('visitante não baixa material', !(await baixar(null, 'public/materiais', `regras/${selo}.pdf`)).ok);
await mudar(admin, 'materiais?titulo=eq.Regras arquivo admin', { nivel_minimo: 'integrante' });
conferir('liberado para integrantes, o integrante baixa', (await baixar(membro, 'authenticated/materiais', `regras/${selo}.pdf`)).ok);

// ------------------------------------------------------------------ admin, histórico e desfazer

conferir('admin vê todos os perfis', (await quantos(admin, 'perfis')) >= 7);
conferir('admin muda a função', deu(await mudar(admin, `perfis?id=eq.${outro.id}`, { papel: criative })));
conferir('página do sistema não é excluída', barrou(await apagar(admin, 'paginas?slug=eq.eventos')));
conferir('endereço reservado não vira página', barrou(await criar(admin, 'paginas', { slug: 'painel', titulo: 'x' })));
const album = (await servico('GET', '/rest/v1/albuns?slug=eq.imersao-2025&select=id,album_fotos(id)')).dados[0];
conferir('admin exclui um álbum', deu(await apagar(admin, `albuns?id=eq.${album.id}`)) && (await quantos(admin, `album_fotos?album_id=eq.${album.id}`)) === 0);
const registro = (await lista(admin, `auditoria?tabela=eq.albuns&acao=eq.excluiu&order=id.desc&limit=1`))[0];
conferir('o histórico diz quem excluiu', registro?.quem === admin.id && registro.resumo !== '', JSON.stringify(registro));
conferir('função do departamento não desfaz', barrou(await rpc(lia, 'desfazer', { p_id: registro.id })));
const volta = await rpc(admin, 'desfazer', { p_id: registro.id });
conferir('desfazer traz o álbum com todas as fotos', deu(volta) && (await quantos(admin, `album_fotos?album_id=eq.${album.id}`)) === album.album_fotos.length, JSON.stringify(volta));
conferir('não desfaz duas vezes', barrou(await rpc(admin, 'desfazer', { p_id: registro.id })));
const antes = (await lista(admin, 'congregacoes?slug=eq.quietude'))[0];
await mudar(admin, `congregacoes?id=eq.${antes.id}`, { nome: 'Outro nome', lat: null });
const edicao = (await lista(admin, `auditoria?tabela=eq.congregacoes&acao=eq.alterou&order=id.desc&limit=1`))[0];
await rpc(admin, 'desfazer', { p_id: edicao.id });
const depois = (await lista(admin, `congregacoes?id=eq.${antes.id}`))[0];
conferir('desfazer devolve os valores de antes', depois.nome === antes.nome && depois.lat === antes.lat, JSON.stringify(depois));

// Frente da igreja no Street View: só a janela do Google
const frente = (vista_rua) => mudar(admin, `congregacoes?id=eq.${antes.id}`, { vista_rua });
const janela = 'https://www.google.com/maps/embed?pb=!6m8!1m7!1sabc!2m2!1d-24.1!2d-46.6!3f24!4f6!5f1.35';
for (const [caso, endereco] of [['código', 'javascript:alert(1)'], ['endereço de outro site', janela.replace('google.com', 'google.com.exemplo.com')], ['endereço com código no fim', `${janela}" onload="alert(1)`]]) conferir(`a frente da igreja não aceita ${caso}`, barrou(await frente(endereco)));
conferir('a frente da igreja aceita a janela do Google e pode ficar vazia', deu(await frente(janela)) && deu(await frente('')));

// Aniversariantes
const aniversario = await criar(admin, 'aniversariantes', { nome: 'Regras Aniversário', dia: 29, mes: 2, congregacao_id: antes.id });
const doAniversario = `aniversariantes?id=eq.${aniversario.dados[0]?.id}`;
const aniversariosNoSite = async () => (await rpc(null, 'conteudo_do_site')).dados.aniversariantes.filter((x) => x.nome === 'Regras Aniversário').length;
conferir('admin cria aniversariante, até de 29 de fevereiro', deu(aniversario), JSON.stringify(aniversario));
for (const [dia, mes] of [[30, 2], [31, 4], [0, 1], [32, 1], [1, 13]]) conferir(`${dia}/${mes} não entra como aniversário`, barrou(await criar(admin, 'aniversariantes', { nome: 'x', dia, mes })));
conferir('aniversariante sai no site', (await aniversariosNoSite()) === 1);
for (const p of [lia, membro]) conferir(`${p.nome} não muda nem exclui aniversariante`, barrou(await mudar(p, doAniversario, { dia: 1 })) && barrou(await apagar(p, doAniversario)));
await mudar(admin, doAniversario, { publicado: false });
conferir('aniversariante escondido não sai no site nem para quem não edita', (await aniversariosNoSite()) === 0 && (await quantos(lia, doAniversario)) === 0 && (await quantos(admin, doAniversario)) === 1);
await liberar(adore, { aniversariantes: 2 });
conferir('função com permissão edita os aniversariantes', deu(await mudar(lia, doAniversario, { dia: 28, publicado: true })) && (await aniversariosNoSite()) === 1);
conferir('o endereço dos aniversariantes não vira outra página', barrou(await criar(admin, 'paginas', { slug: 'aniversariantes', titulo: 'x' })));

// Arrastar para mudar a ordem
const fila = async () => (await servico('GET', '/rest/v1/versiculos?select=id&order=ordem,criado_em')).dados.map((v) => v.id);
const original = await fila();
const invertida = [...original].reverse();
await rpc(membro, 'ordenar', { p_tabela: 'versiculos', p_ids: invertida });
conferir('integrante não muda a ordem', (await fila()).join() === original.join());
conferir('visitante não chama a função de ordem', barrou(await rpc(null, 'ordenar', { p_tabela: 'versiculos', p_ids: invertida })));
conferir('função com nível de edição muda a ordem', (await rpc(lia, 'ordenar', { p_tabela: 'versiculos', p_ids: invertida })).status < 300 && (await fila()).join() === invertida.join());
const daOrdem = (await lista(admin, 'auditoria?tabela=eq.versiculos&acao=eq.alterou&order=id.desc&limit=1'))[0];
conferir('mudar a ordem é uma ação só no histórico', (await quantos(admin, `auditoria?lote=eq.${daOrdem.lote}`)) > 1);
conferir('desfazer devolve a ordem inteira', deu(await rpc(admin, 'desfazer', { p_id: daOrdem.id })) && (await fila()).join() === original.join());
conferir('só as listas com ordem aceitam ser ordenadas', barrou(await rpc(admin, 'ordenar', { p_tabela: 'perfis', p_ids: [admin.id] })));

const versao1 = (await rpc(null, 'versao_do_site')).dados;
await mudar(admin, `congregacoes?id=eq.${antes.id}`, { ordem: antes.ordem });
conferir('a versão muda a cada edição', (await rpc(null, 'versao_do_site')).dados !== versao1);

const admins = (await servico('GET', '/rest/v1/perfis?papel=eq.admin&status=eq.ativo&select=id')).dados.filter((a) => a.id !== admin.id);
for (const a of admins) await servico('PATCH', `/rest/v1/perfis?id=eq.${a.id}`, { papel: 'integrante' });
conferir('o último admin não sai do cargo', barrou(await mudar(admin, `perfis?id=eq.${admin.id}`, { papel: adore })));
conferir('o último admin não é excluído', (await servico('DELETE', `/auth/v1/admin/users/${admin.id}`)).status >= 400);
for (const a of admins) await servico('PATCH', `/rest/v1/perfis?id=eq.${a.id}`, { papel: 'admin' });

// ------------------------------------------------------------------ visitas ao site e saúde do banco

const daVisita = { visitor: crypto.randomUUID(), session: crypto.randomUUID() };
const registrar = (p, eventos, resto = {}) => rpc(p, 'analytics_track', { p: { ...daVisita, events: eventos, visible_ms: 5000, device: 'mobile', browser: 'Chrome', os: 'Android', ...resto } });
const visitas = (p) => rpc(p, 'analytics_summary', { p_from: new Date(Date.now() - 3600e3).toISOString(), p_to: new Date(Date.now() + 60e3).toISOString() });
const contadas = async (p) => { const k = (await visitas(p)).dados?.kpis; return k && `${k.sessions} visitas, ${k.pageviews} páginas`; };
const inicio = (await visitas(admin)).dados.kpis;
const comUmaAMais = `${inicio.sessions + 1} visitas, ${inicio.pageviews + 1} páginas`;
conferir('visitante registra a visita e não recebe nada de volta', await registrar(anonimo, [{ event: 'pageview', path: '/regras' }]).then((r) => r.status < 300 && !r.dados) && (await contadas(admin)) === comUmaAMais);
conferir('visita sem página aberta, com código torto ou com endereço estranho é ignorada sem erro', (await Promise.all([
  registrar(anonimo, [{ event: 'click', path: '/', target: 'cta' }], { session: crypto.randomUUID() }), registrar(anonimo, [{ event: 'pageview', path: '/' }], { session: 'x' }),
  registrar(anonimo, [{ event: 'pageview', path: 'https://outro.site/' }], { session: crypto.randomUUID() }), rpc(anonimo, 'analytics_track', { p: 'x' }),
])).every((r) => r.status < 300) && (await contadas(admin)) === comUmaAMais);
conferir('ninguém mexe na visita de outro navegador', (await registrar(anonimo, [{ event: 'pageview', path: '/regras' }], { visitor: crypto.randomUUID() })).status < 300 && (await contadas(admin)) === comUmaAMais);
conferir('visitante não vê os números', barrou(await visitas(anonimo)));
for (const p of [membro, lia, pendente, bloqueado, provisoria]) conferir(`${p.nome} não vê os números sem permissão`, (await visitas(p)).status === 403);
await liberar(adore, { observabilidade: 1 });
conferir('função com permissão vê os números', (await contadas(lia)) === comUmaAMais && (await visitas(davi)).status === 403);
conferir('as tabelas das visitas não estão na internet', (await Promise.all([anonimo, membro, admin].flatMap((p) => ['analytics_sessions', 'analytics_events', 'measurements', 'run_log'].map((t) => chamar('GET', `/rest/v1/${t}?limit=1`, { token: p?.token }))))).every((r) => r.status === 404));

const horario = (p, acao, h, m) => rpc(p, `db_health_${acao}_schedule`, { p_hour: h, p_minute: m });
for (const p of [anonimo, membro, lia, pendente, bloqueado, provisoria]) {
  const respostas = await Promise.all([rpc(p, 'db_health_get_report'), rpc(p, 'db_health_run_now'), horario(p, 'add', 4, 44), horario(p, 'remove', 3, 0)]);
  conferir(`${p?.nome ?? 'visitante'} não vê nem mexe na saúde do banco`, respostas.every((r) => r.status === 403 || r.status === 401), JSON.stringify(respostas.map((r) => r.status)));
}
const medida = await rpc(admin, 'db_health_run_now');
const saude = (await rpc(admin, 'db_health_get_report')).dados;
conferir('administrador mede o banco e vê o resultado', medida.dados?.ok === true && saude.latest.dbSizeBytes > 0 && saude.lastAttempt.status === 'success');
conferir('nenhuma tabela da internet está sem regra de acesso', saude.latest.securityFindings.length === 0, JSON.stringify(saude.latest.securityFindings));
const horarios = saude.schedules.length;
conferir('administrador inclui um horário, sem repetir', (await horario(admin, 'add', 4, 44)).dados.length === horarios + 1 && (await horario(admin, 'add', 4, 44)).dados.length === horarios + 1);
conferir('horário que não existe não entra', barrou(await horario(admin, 'add', 24, 0)) && barrou(await horario(admin, 'add', 3, 60)));
conferir('administrador tira o horário', (await horario(admin, 'remove', 4, 44)).dados.length === horarios);
if (horarios === 1) conferir('o último horário não sai', barrou(await horario(admin, 'remove', saude.schedules[0].hour, saude.schedules[0].minute)));

// Trocar a senha provisória libera a conta
await chamar('PUT', '/auth/v1/user', { token: provisoria.token, corpo: { password: 'Outra-senha-2' } });
conferir('trocar a senha provisória libera o acesso', (await rpc(provisoria, 'meu_acesso')).dados.perfil.precisa_trocar_senha === false && (await quantos(provisoria, 'perfis')) > 1);

// ------------------------------------------------------------------ limpeza

for (const [t, f] of [['aniversariantes', 'nome=eq.Regras Aniversário'], ['mensagens', 'nome=eq.Teste Regras'], ['mensagens', 'mensagem=eq.Teste%20Regras%3F'], ['testemunhos', 'nome=eq.Teste Regras'], ['ideias', 'titulo=in.("Uma ideia","Ideia do Ivo")'], ['evento_presencas', 'nome=eq.Teste Regras'], ['solicitacoes_acesso', 'email=like.*regras.local'], ['avisos', 'titulo=like.Regras*'], ['escalas', 'titulo=eq.Regras'], ['materiais', 'titulo=like.Regras*'], ['eventos', 'slug=in.(teste-adore,teste-criative)']])
  await servico('DELETE', `/rest/v1/${t}?${f}`);
for (const d of departamentos) {
  await rpc(admin, 'copiar_permissoes', { p_de: 'integrante', p_para: d.id });
  await liberar(d.id, { departamentos: 1, mensagens: d.slug === 'conselheiros' ? 1 : 0 });
}
for (const p of [lia, davi, sara, membro, outro, pendente, bloqueado, provisoria, admin]) await servico('DELETE', `/auth/v1/admin/users/${p.id}`);

console.log(`${feitos - falhas} de ${feitos} regras conferidas${falhas ? `, ${falhas} com falha` : ''}.`);
process.exit(falhas ? 1 : 0);
