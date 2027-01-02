import { useMemo, useState, type ReactNode } from 'react';
import { dataPorExtenso, diasAte, hora } from '../../dominio/datas';
import { conversaWhatsApp, linkWhatsApp } from '../../dominio/links';
import { criarSlug } from '../../dominio/texto';
import { usarAcesso } from '../acesso';
import { FUNCOES_FIXAS, moduloDe, MODULOS, NOME_DA_TABELA, SECOES, type Nivel, type Papel } from '../catalogo';
import { alterar, contas, desfazer, excluir, listar, mudou, obter, rpc, usarDados, usarTabela, type Linha } from '../dados';
import { Campos } from '../formulario/Campos';
import { validar, type Campo, type Escolha, type Grupo, type Valores } from '../formulario/tipos';
import { Miniatura } from '../midias';
import { porEscrito } from '../movimento';
import { Elo, irPara } from '../rota';
import { avisar, avisarErro, Botao, Busca, Cabecalho, Carregando, combina, confirmar, copiar, Dialogo, Falha, Filtros, Marca, Vazio } from '../ui';
import { BarraDeSalvar, Grupos } from './Edicao';
import { usarResumo } from './Inicio';

// ---------------------------------------------------------------- usuários

/** As funções na ordem de escolher: integrante, uma para cada departamento e administrador. */
function usarFuncoes(): Escolha[] | undefined {
  const departamentos = usarTabela('departamentos');
  return useMemo(() => departamentos && [['integrante', FUNCOES_FIXAS.integrante], ...departamentos.map((d): Escolha => [d.id, d.nome]), ['admin', FUNCOES_FIXAS.admin]], [departamentos]);
}
const nomeDaFuncao = (funcoes: Escolha[], papel: Papel) => funcoes.find(([id]) => id === papel)?.[1] ?? '';

/** Administrador muda tudo, inclusive as contas dos outros. Por isso o painel pergunta antes. */
const confirmarAdmin = (nome: string) => confirmar({ titulo: `Dar a ${nome} a função de administrador?`, texto: 'Essa pessoa vai poder mudar tudo no site, inclusive as contas e as permissões de todos.', sim: 'Dar a função' });

/** Mensagem pronta para copiar ou mandar pelo WhatsApp. */
function MensagemPronta({ titulo, texto, telefone, aoFechar, children }: { titulo: string; texto: string; telefone?: string; aoFechar: () => void; children: ReactNode }) {
  return (
    <Dialogo titulo={titulo} aoFechar={aoFechar} pe={<><Botao estilo="forte" onClick={() => copiar(texto, 'Mensagem copiada.')}>Copiar mensagem</Botao><a className="b b-linha" href={(telefone && conversaWhatsApp(telefone, texto)) || linkWhatsApp(texto)} target="_blank" rel="noopener"><span>Mandar pelo WhatsApp</span></a></>}>{children}</Dialogo>
  );
}

/** A senha provisória só aparece uma vez. */
function SenhaPronta({ nome, email, senha, telefone, aoFechar }: { nome: string; email: string; senha: string; telefone?: string; aoFechar: () => void }) {
  const primeiro = nome.split(' ')[0];
  return (
    <MensagemPronta titulo="Acesso pronto" telefone={telefone} aoFechar={aoFechar} texto={`A paz do Senhor, ${primeiro}!\n\nO seu acesso ao painel da Expansão está pronto.\n\nEntre em: ${location.origin}/entrar\nE-mail: ${email}\nSenha provisória: ${senha}\n\nNo primeiro acesso você escolhe a sua própria senha.`}>
      <p>Mande para {primeiro}, só para essa pessoa. A senha não aparece de novo depois que você fechar.</p>
      <dl className="credencial"><div><dt>E-mail</dt><dd>{email}</dd></div><div><dt>Senha provisória</dt><dd>{senha}</dd></div></dl>
    </MensagemPronta>
  );
}

const camposDaConta = (funcoes: Escolha[]): Campo[] => [
  { nome: 'nome', rotulo: 'Nome', tipo: 'texto', max: 120, obrigatorio: true },
  { nome: 'email', rotulo: 'E-mail', tipo: 'texto', modo: 'email', max: 160, obrigatorio: true, largura: 'meia', ajuda: 'É com ele que a pessoa entra.' },
  { nome: 'telefone', rotulo: 'WhatsApp', tipo: 'texto', modo: 'tel', max: 30, largura: 'meia' },
  { nome: 'papel', rotulo: 'Função', tipo: 'escolha', opcoes: funcoes, largura: 'meia', ajuda: 'O que cada função acessa você escolhe em Permissões.' },
  { nome: 'congregacao_id', rotulo: 'Congregação', tipo: 'relacao', tabela: 'congregacoes', vazio: 'Não informada', largura: 'meia' },
];
const LIGAR: Campo = { nome: 'integrante_id', rotulo: 'Quem é na lista de integrantes', tipo: 'relacao', tabela: 'integrantes', ordem: [['nome', true]], vazio: 'Não está na lista', ajuda: 'É esta ligação que mostra as escalas da pessoa e os departamentos em que ela serve.' };

export function NovoUsuario() {
  const { dados: perfis } = usarDados('perfis', () => listar('perfis', { ordem: [['nome', true]] }));
  const funcoes = usarFuncoes();
  const [v, setV] = useState<Valores>({ nome: '', email: '', telefone: '', congregacao_id: null, papel: 'integrante', integrante_id: null, criar_ficha: true });
  const [erros, setErros] = useState<Record<string, string>>({});
  const [ocupado, setOcupado] = useState(false);
  const [pronto, setPronto] = useState<{ email: string; senha: string } | null>(null);
  if (!perfis || !funcoes) return <Carregando />;
  const campos: Campo[] = [...camposDaConta(funcoes), { ...LIGAR, filtro: (l: Linha) => !perfis.some((x) => x.integrante_id === l.id) } as Campo, { nome: 'criar_ficha', rotulo: 'Colocar a pessoa na lista de integrantes do site', tipo: 'sim_nao', quando: (x) => !x.integrante_id }];
  const salvar = async () => {
    const e = validar(campos, v);
    if (v.email && !/^\S+@\S+\.\S+$/.test(v.email.trim())) e.email = 'Confira o e-mail.';
    setErros(e);
    if (Object.keys(e).length || (v.papel === 'admin' && !(await confirmarAdmin(v.nome.trim())))) return;
    setOcupado(true);
    try {
      setPronto(await contas('criar', { nome: v.nome.trim(), email: v.email.trim().toLowerCase(), papel: v.papel, telefone: v.telefone, congregacao_id: v.congregacao_id ?? undefined, integrante_id: v.integrante_id ?? undefined, criar_ficha: !v.integrante_id && v.criar_ficha ? true : undefined }));
    } catch (erro) { avisarErro(erro); }
    setOcupado(false);
  };
  return (
    <>
      <Cabecalho titulo="Dar acesso a alguém" texto="O painel cria a conta com uma senha provisória. No primeiro acesso, a pessoa escolhe a própria senha." voltar={{ para: 'usuarios', rotulo: 'Usuários' }} />
      <Grupos grupos={[{ titulo: 'A pessoa', campos }]} valores={v} erros={erros} aoMudar={(n) => { setV(n); setErros({}); }} />
      <div className="barra" data-mudou=""><Botao estilo="forte" ocupado={ocupado} onClick={salvar}>{ocupado ? 'Criando…' : 'Criar acesso'}</Botao></div>
      {pronto && <SenhaPronta nome={v.nome} telefone={v.telefone} {...pronto} aoFechar={() => irPara('usuarios')} />}
    </>
  );
}

function quandoFoi(d: string | null | undefined): string {
  if (!d) return 'nunca entrou';
  const n = -diasAte(d);
  return n === 0 ? `entrou hoje, ${hora(d)}` : n === 1 ? 'entrou ontem' : n < 30 ? `entrou há ${n} dias` : `entrou em ${dataPorExtenso(d)}`;
}

export function Usuario({ id }: { id: string }) {
  const eu = usarAcesso().perfil.id;
  const { dados: perfis } = usarDados('perfis', () => listar('perfis', { ordem: [['nome', true]] }));
  const { dados: acessos } = usarDados('perfis:acessos', () => rpc<{ id: string; ultimo_acesso: string | null }[]>('acessos'));
  const funcoes = usarFuncoes();
  const p = perfis?.find((x) => x.id === id);
  if (!perfis || !funcoes) return <Carregando />;
  if (!p) return <><Cabecalho titulo="Usuários" voltar={{ para: 'usuarios', rotulo: 'Usuários' }} /><Vazio titulo="Esta conta não existe mais" /></>;
  return <EditarUsuario key={p.atualizado_em} p={p} funcoes={funcoes} euMesmo={eu === id} usados={new Set(perfis.filter((x) => x.id !== id).map((x) => x.integrante_id))} ultimo={acessos?.find((a) => a.id === id)?.ultimo_acesso} />;
}

function EditarUsuario({ p, funcoes, euMesmo, usados, ultimo }: { p: Linha; funcoes: Escolha[]; euMesmo: boolean; usados: Set<string | null>; ultimo?: string | null }) {
  const [v, setV] = useState<Valores>(p);
  const [erros, setErros] = useState<Record<string, string>>({});
  const [ocupado, setOcupado] = useState(false);
  const [senha, setSenha] = useState<{ email: string; senha: string } | null>(null);
  const campos: Campo[] = [
    ...camposDaConta(funcoes), { ...LIGAR, filtro: (l: Linha) => !usados.has(l.id) } as Campo,
    { nome: 'status', rotulo: 'Situação', tipo: 'escolha', opcoes: [['ativo', 'Liberada', 'Entra normalmente'], ['bloqueado', 'Bloqueada', 'Não entra, mas nada é apagado'], ...(p.status === 'pendente' ? [['pendente', 'Esperando', 'Ainda sem aprovação'] as Escolha] : [])] },
  ];
  const mudou = campos.some((c) => (v[c.nome] ?? null) !== (p[c.nome] ?? null));
  const salvar = async () => {
    const e = validar(campos, v);
    if (!/^\S+@\S+\.\S+$/.test(v.email.trim())) e.email = 'Confira o e-mail.';
    setErros(e);
    if (Object.keys(e).length || ocupado) return;
    if (euMesmo && v.papel !== 'admin' && !(await confirmar({ titulo: 'Deixar de ser administrador?', texto: 'Você deixa de ver esta tela assim que salvar.', sim: 'Deixar', perigo: true }))) return;
    if (v.papel === 'admin' && p.papel !== 'admin' && !(await confirmarAdmin(v.nome.trim()))) return;
    setOcupado(true);
    try {
      const { email, ...outros } = Object.fromEntries(campos.filter((c) => (v[c.nome] ?? null) !== (p[c.nome] ?? null)).map((c) => [c.nome, v[c.nome]])) as Valores;
      if (email) await contas('trocar_email', { id: p.id, email: email.trim().toLowerCase() });
      if (Object.keys(outros).length) await alterar('perfis', p.id, outros);
      avisar('Conta salva.');
    } catch (erro) { avisarErro(erro); }
    setOcupado(false);
  };
  const novaSenha = async () => {
    if (!(await confirmar({ titulo: 'Criar senha nova?', texto: `A senha atual de ${p.nome} para de funcionar na hora.`, sim: 'Criar senha' }))) return;
    setOcupado(true);
    try { setSenha(await contas('nova_senha', { id: p.id })); } catch (e) { avisarErro(e); }
    setOcupado(false);
  };
  const apagar = async () => {
    if (!(await confirmar({ titulo: 'Excluir esta conta?', texto: `${p.nome} deixa de entrar no painel. O nome na lista de integrantes continua.`, sim: 'Excluir', perigo: true }))) return;
    setOcupado(true);
    try { await contas('excluir', { id: p.id }); avisar('Conta excluída.'); irPara('usuarios'); } catch (e) { avisarErro(e); setOcupado(false); }
  };
  return (
    <>
      <Cabecalho titulo={p.nome || p.email} texto={quandoFoi(ultimo).replace(/^./, (l) => l.toUpperCase()) + (p.precisa_trocar_senha ? '. Ainda usa a senha provisória.' : '.')} voltar={{ para: 'usuarios', rotulo: 'Usuários' }}><Botao icone="cadeado" disabled={ocupado} onClick={novaSenha}>Senha nova</Botao></Cabecalho>
      <Grupos grupos={[{ titulo: 'A conta', campos }]} valores={v} erros={erros} aoMudar={(n) => { setV(n); setErros({}); }} />
      <BarraDeSalvar mudou={mudou} ocupado={ocupado} salvar={salvar} descartar={() => setV(p)}>{!euMesmo && <Botao estilo="perigo" icone="lixo" disabled={ocupado} onClick={apagar}>Excluir</Botao>}</BarraDeSalvar>
      {senha && <SenhaPronta nome={p.nome} telefone={p.telefone} {...senha} aoFechar={() => setSenha(null)} />}
    </>
  );
}

/** Conta criada pelo site. O administrador confere quem é, escolhe a função e aprova. */
function ContaNova({ p, funcoes, perfis, integrantes, aoAprovar }: { p: Linha; funcoes: Escolha[]; perfis: Linha[]; integrantes: Linha[]; aoAprovar: () => void }) {
  const igreja = usarTabela('congregacoes')?.find((c) => c.id === p.congregacao_id)?.nome;
  const equipes = usarDados('departamento_equipe:lideres', () => listar('departamento_equipe', { filtro: (q) => q.eq('lider', true) })).dados;
  const livre = (i: Linha) => !perfis.some((x) => x.integrante_id === i.id);
  const [v, setV] = useState<Valores>({ papel: 'integrante', integrante_id: integrantes.find((i) => livre(i) && criarSlug(i.nome) === criarSlug(p.nome))?.id ?? null });
  const [ocupado, setOcupado] = useState(false);
  const serve = nomeDaFuncao(funcoes, p.departamento_informado);
  const cuida = equipes?.filter((e) => e.integrante_id && e.integrante_id === v.integrante_id).map((e) => nomeDaFuncao(funcoes, e.departamento_id)).join(' e ');
  const conversa = conversaWhatsApp(p.telefone);
  const campos: Campo[] = [
    { nome: 'papel', rotulo: 'Função', tipo: 'escolha', opcoes: funcoes, largura: 'meia' },
    { ...LIGAR, largura: 'meia', filtro: livre, ajuda: cuida ? `Está na liderança de ${cuida}: a conta também vai cuidar dessa página.` : undefined } as Campo,
  ];
  const aprovar = async () => {
    if (v.papel === 'admin' && !(await confirmarAdmin(p.nome))) return;
    setOcupado(true);
    try { await alterar('perfis', p.id, { ...v, status: 'ativo' }); aoAprovar(); } catch (e) { avisarErro(e); }
    setOcupado(false);
  };
  const recusar = async () => {
    if (!(await confirmar({ titulo: `Recusar a conta de ${p.nome}?`, texto: 'A conta é apagada. Se for engano, a pessoa pode criar outra.', sim: 'Recusar', perigo: true }))) return;
    setOcupado(true);
    try { await contas('excluir', { id: p.id }); avisar('Conta recusada.'); } catch (e) { avisarErro(e); setOcupado(false); }
  };
  return (
    <li>
      <h3>{p.nome || p.email}</h3>
      <dl className="ficha">
        <div><dt>E-mail</dt><dd>{p.email}</dd></div>
        <div><dt>WhatsApp</dt><dd>{conversa ? <a href={conversa} target="_blank" rel="noopener">{p.telefone}</a> : p.telefone || 'Não informou'}</dd></div>
        <div><dt>Congregação</dt><dd>{igreja ?? 'Não informou'}</dd></div>
        <div><dt>Departamento em que serve</dt><dd>{serve || 'Não informou'}</dd></div>
        <div><dt>Criou a conta em</dt><dd>{dataPorExtenso(p.criado_em)}, {hora(p.criado_em)}</dd></div>
      </dl>
      <Campos campos={campos} valores={v} aoMudar={setV} travado={ocupado} />
      <div className="acoes"><Botao estilo="forte" ocupado={ocupado} onClick={aprovar}>Aprovar</Botao><Botao estilo="perigo" disabled={ocupado} onClick={recusar}>Recusar</Botao></div>
    </li>
  );
}

function Pedidos({ perfis }: { perfis: Linha[] }) {
  const { dados, erro, recarregar } = usarDados('solicitacoes_acesso', () => listar('solicitacoes_acesso', { ordem: [['criado_em', false]] }));
  const integrantes = usarTabela('integrantes', [['nome', true]]);
  const funcoes = usarFuncoes();
  const [senha, setSenha] = useState<{ nome: string; telefone: string; email: string; senha: string } | null>(null);
  const [aprovada, setAprovada] = useState<Linha | null>(null);
  if (erro) return <Falha erro={erro} tentar={recarregar} />;
  if (!dados || !integrantes || !funcoes) return <Carregando linhas={3} />;
  const novas = perfis.filter((p) => p.status === 'pendente').sort((a, b) => a.criado_em.localeCompare(b.criado_em));
  const senhas = dados.filter((s) => s.situacao === 'pendente');
  const antigos = dados.filter((s) => s.situacao !== 'pendente').slice(0, 20);
  const recusar = async (s: Linha) => { try { await alterar('solicitacoes_acesso', s.id, { situacao: 'recusada' }); avisar('Pedido recusado.'); } catch (e) { avisarErro(e); } };
  const gerar = async (s: Linha, p: Linha) => {
    if (!(await confirmar({ titulo: 'Criar senha nova?', texto: `Confirme com ${p.nome} que foi mesmo essa pessoa que pediu. Depois mande a senha só para ela.`, sim: 'Criar senha' }))) return;
    try { setSenha({ nome: p.nome, telefone: p.telefone || s.telefone, ...(await contas<{ email: string; senha: string }>('nova_senha', { id: p.id, solicitacao_id: s.id })) }); } catch (e) { avisarErro(e); }
  };
  const detalhe = (s: Linha) => [s.email, s.telefone, dataPorExtenso(s.criado_em)].filter(Boolean).join(' · ');
  return (
    <>
      {!novas.length && !senhas.length && <Vazio titulo="Nenhum pedido esperando"><p>Quem cria a conta ou esquece a senha na página de entrada aparece aqui.</p></Vazio>}
      {novas.length > 0 && (
        <section className="bloco-lista">
          <h2>Contas para aprovar</h2>
          <p className="guia-lista">O site não confere e-mail nem telefone. Antes de aprovar, confirme com a pessoa que a conta é dela.</p>
          <ul className="pedidos">{novas.map((p) => <ContaNova key={p.id} p={p} funcoes={funcoes} perfis={perfis} integrantes={integrantes} aoAprovar={() => setAprovada(p)} />)}</ul>
        </section>
      )}
      {senhas.length > 0 && (
        <section className="bloco-lista">
          <h2>Senhas esquecidas</h2>
          <ul className="pedidos">
            {senhas.map((s) => {
              const p = perfis.find((x) => x.email.toLowerCase() === s.email.toLowerCase());
              return (
                <li key={s.id}>
                  <h3>{s.nome || p?.nome || s.email}</h3>
                  <p className="miudo">{detalhe(s)}</p>
                  {!p && <p className="miudo">Esta conta não existe mais.</p>}
                  <div className="acoes">{p && <Botao estilo="forte" onClick={() => gerar(s, p)}>Criar senha nova</Botao>}<Botao estilo="texto" onClick={() => recusar(s)}>{p ? 'Recusar' : 'Tirar da lista'}</Botao></div>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      {antigos.length > 0 && <section className="bloco-lista"><h2>Senhas já resolvidas</h2><ul className="linhas simples">{antigos.map((s) => <li key={s.id}><div className="linha"><span className="linha-texto"><b>{s.nome || s.email}</b><small>{detalhe(s)}</small></span><Marca>{s.situacao === 'aprovada' ? 'Senha criada' : 'Recusado'}</Marca></div></li>)}</ul><Botao estilo="texto" onClick={async () => { if (await confirmar({ titulo: 'Limpar os pedidos resolvidos?', texto: 'Os nomes, e-mails e telefones destes pedidos são apagados.', sim: 'Limpar', perigo: true })) Promise.all(antigos.map((s) => excluir('solicitacoes_acesso', s.id))).then(() => avisar('Lista limpa.'), avisarErro); }}>Limpar esta lista</Botao></section>}
      {senha && <SenhaPronta {...senha} aoFechar={() => setSenha(null)} />}
      {aprovada && (
        <MensagemPronta titulo="Conta aprovada" telefone={aprovada.telefone} aoFechar={() => setAprovada(null)} texto={`A paz do Senhor, ${aprovada.nome.split(' ')[0]}!\n\nA sua conta no site da Expansão foi aprovada.\n\nEntre em: ${location.origin}/entrar\nE-mail: ${aprovada.email}\nSenha: a que você escolheu quando criou a conta.`}>
          <p>{aprovada.nome} já pode entrar com o e-mail e a senha que escolheu. O site não avisa sozinho: mande a mensagem para contar.</p>
        </MensagemPronta>
      )}
    </>
  );
}

export function Usuarios({ aba }: { aba: 'pessoas' | 'pedidos' }) {
  const { dados, erro, recarregar } = usarDados('perfis', () => listar('perfis', { ordem: [['nome', true]] }));
  const { dados: acessos } = usarDados('perfis:acessos', () => rpc<{ id: string; ultimo_acesso: string | null }[]>('acessos'));
  const integrantes = usarTabela('integrantes', [['nome', true]]);
  const funcoes = usarFuncoes() ?? [];
  const resumo = usarResumo();
  const [procura, setProcura] = useState('');
  const pessoas = dados?.filter((p) => p.status !== 'pendente');
  const vistos = (pessoas ?? []).filter((p) => combina(`${p.nome} ${p.email} ${nomeDaFuncao(funcoes, p.papel)}`, procura));
  return (
    <>
      <Cabecalho titulo="Usuários" texto="Quem entra no painel e a função de cada pessoa."><Botao estilo="forte" para="usuarios/novo">Dar acesso a alguém</Botao></Cabecalho>
      <div className="ferramentas">
        <Filtros rotulo="Mostrar" valor={aba} aoMudar={(v) => irPara(v === 'pedidos' ? 'usuarios/pedidos' : 'usuarios')} opcoes={[{ chave: 'pessoas', nome: 'Pessoas', total: pessoas?.length }, { chave: 'pedidos', nome: 'Pedidos', total: resumo ? resumo.contas + resumo.solicitacoes : undefined }]} />
        {aba === 'pessoas' && (pessoas?.length ?? 0) > 8 && <Busca valor={procura} aoMudar={setProcura} rotulo="Procurar" />}
      </div>
      {erro ? <Falha erro={erro} tentar={recarregar} /> : !dados ? <Carregando /> : aba === 'pedidos' ? <Pedidos perfis={dados} /> : (
        <ul className="linhas">
          {vistos.map((p) => (
            <li key={p.id}><Elo className="linha" para={`usuarios/${p.id}`}><Miniatura id={integrantes?.find((i) => i.id === p.integrante_id)?.foto_id} letra={p.nome || p.email} className="retrato" /><span className="linha-texto"><b>{p.nome || p.email}</b><small>{p.email} · {quandoFoi(acessos?.find((a) => a.id === p.id)?.ultimo_acesso)}</small></span><span className="linha-marcas">{p.status === 'bloqueado' && <Marca tom="vermelho">Bloqueada</Marca>}<Marca tom={p.papel === 'admin' ? 'preto' : p.papel === 'integrante' ? undefined : 'ouro'}>{nomeDaFuncao(funcoes, p.papel)}</Marca></span></Elo></li>
          ))}
        </ul>
      )}
    </>
  );
}

// ---------------------------------------------------------------- permissões

const NIVEIS: [Nivel, string][] = [[0, 'Não acessa'], [1, 'Vê'], [2, 'Edita']];

export function Permissoes() {
  const { dados, erro, recarregar } = usarDados('permissoes', () => listar('permissoes'));
  const funcoes = usarFuncoes()?.filter(([id]) => id !== 'admin');
  const [papel, setPapel] = useState<Papel>('integrante');
  if (erro) return <><Cabecalho titulo="Permissões" /><Falha erro={erro} tentar={recarregar} /></>;
  const cabecalho = <Cabecalho titulo="Permissões" texto="O que cada função vê e muda. Vale na hora, para todos que têm a função. Administradores sempre podem tudo." />;
  if (!dados || !funcoes) return <>{cabecalho}<Carregando /></>;
  const nome = nomeDaFuncao(funcoes, papel);
  const nivel = (modulo: string) => (dados.find((p) => p.papel === papel && p.modulo === modulo)?.nivel ?? 0) as Nivel;
  const mudar = async (modulo: string, novo: Nivel, tela: string) => {
    try { await alterar('permissoes', `${papel}:${modulo}`, { nivel: novo }); avisar(`${nome}: ${tela}, ${NIVEIS[novo][1].toLowerCase()}.`); } catch (e) { avisarErro(e); }
  };
  const copiarDe = async (de: Papel) => {
    if (!(await confirmar({ titulo: `Deixar ${nome} igual a ${nomeDaFuncao(funcoes, de)}?`, texto: `O que ${nome} acessa hoje é trocado pelo que ${nomeDaFuncao(funcoes, de)} acessa.`, sim: 'Copiar' }))) return;
    try { await rpc('copiar_permissoes', { p_de: de, p_para: papel }); mudou('permissoes'); avisar(`${nome} agora tem os mesmos acessos de ${nomeDaFuncao(funcoes, de)}.`); } catch (e) { avisarErro(e); }
  };
  return (
    <>
      {cabecalho}
      <div className="ferramentas"><Filtros rotulo="Função" valor={papel} aoMudar={setPapel} opcoes={funcoes.map(([chave, rotulo]) => ({ chave, nome: rotulo }))} /></div>
      <div className="funcao">
        <p>{papel === 'integrante' ? 'É a função de quem participa da mocidade e não cuida de um departamento.' : `Quem tem a função ${nome} cuida da página e da equipe do departamento e recebe os avisos e materiais dele. O resto você escolhe aqui.`}</p>
        <select aria-label={`Copiar para ${nome} os acessos de outra função`} value="" onChange={(e) => copiarDe(e.target.value)}><option value="" disabled>Copiar os acessos de…</option>{funcoes.filter(([id]) => id !== papel).map(([id, rotulo]) => <option key={id} value={id}>{rotulo}</option>)}</select>
      </div>
      {SECOES.map((s) => {
        const modulos = MODULOS.filter((m) => m.secao === s && !m.soAdmin);
        return modulos.length > 0 && (
          <section key={s} className="permissoes">
            <h2>{s}</h2>
            {modulos.map((m) => {
              const n = nivel(m.chave);
              return (
                <div key={m.chave} className="permissao" role="radiogroup" aria-labelledby={`p-${m.chave}`}>
                  <h3 id={`p-${m.chave}`}>{m.nome}</h3>
                  <p className="miudo">{n === 2 ? m.editar : n === 1 ? m.ver : 'Não aparece no painel'}</p>
                  <div className="niveis">{NIVEIS.filter(([v]) => !(v === 1 && m.semVer) && !(v === 2 && m.soVer)).map(([v, rotulo]) => <label key={v} data-nivel={v}><input type="radio" name={`${papel}-${m.chave}`} checked={n === v} onChange={() => mudar(m.chave, v, m.nome)} /><span>{rotulo}</span></label>)}</div>
                </div>
              );
            })}
          </section>
        );
      })}
    </>
  );
}

// ---------------------------------------------------------------- configurações

const CONFIG: Grupo[] = [
  { titulo: 'Identidade', campos: [{ nome: 'nome', rotulo: 'Nome', tipo: 'texto', max: 80, obrigatorio: true }, { nome: 'slogan', rotulo: 'Lema', tipo: 'texto', max: 120 }, { nome: 'igreja', rotulo: 'Igreja', tipo: 'texto', max: 120 }, { nome: 'descricao', rotulo: 'Resumo do site', tipo: 'paragrafo', linhas: 3, max: 300, ajuda: 'Aparece no Google e quando alguém manda o link.' }] },
  {
    titulo: 'Contato e redes',
    campos: [
      { nome: 'email', rotulo: 'E-mail', tipo: 'texto', modo: 'email', max: 160, obrigatorio: true, largura: 'meia' }, { nome: 'whatsapp', rotulo: 'WhatsApp', tipo: 'texto', modo: 'tel', max: 20, largura: 'meia', exemplo: '13 99999-9999', ajuda: 'Com DDD. Vazio, o site não mostra o botão.' },
      { nome: 'instagram', rotulo: 'Instagram', tipo: 'texto', max: 80, largura: 'meia', exemplo: 'expansao.praiagrande' }, { nome: 'youtube', rotulo: 'YouTube', tipo: 'texto', max: 160, largura: 'meia', exemplo: 'https://youtube.com/@…' },
      { nome: 'agenda_google', rotulo: 'Google Agenda', tipo: 'link', externo: true, ajuda: 'Abre pelo botão “Baixar o calendário”. Evento cadastrado aqui no painel não entra nele sozinho.' },
    ],
  },
  { titulo: 'Faixa de aviso', ajuda: 'Uma linha amarela no alto de todas as páginas. Boa para mudança de horário e recado urgente.', campos: [{ nome: 'aviso_topo', rotulo: 'Texto', tipo: 'texto', max: 140, exemplo: 'Hoje o culto começa às 19h' }, { nome: 'aviso_topo_url', rotulo: 'Leva para', tipo: 'link', quando: (v) => Boolean(v.aviso_topo) }] },
  { titulo: 'Filme e música', campos: [{ nome: 'musica_titulo', rotulo: 'Nome da música', tipo: 'texto', max: 80 }, { nome: 'musica_url', rotulo: 'Música', tipo: 'arquivo', midia: 'audio' }, { nome: 'filme_url', rotulo: 'Filme', tipo: 'arquivo', midia: 'video', ajuda: 'Aparece na página inicial com a chave “Mostrar o filme” ligada, em Páginas.' }, { nome: 'filme_capa', rotulo: 'Capa do filme', tipo: 'arquivo', midia: 'imagem' }] },
  { titulo: 'Google e compartilhamento', campos: [{ nome: 'aparecer_no_google', rotulo: 'Deixar o Google mostrar o site', tipo: 'sim_nao', ajuda: 'A página de integrantes fica sempre de fora, para proteger os menores de idade.' }, { nome: 'imagem_compartilhar', rotulo: 'Imagem do link compartilhado', tipo: 'arquivo', midia: 'imagem' }] },
];

export function Configuracoes() {
  const { dados, erro, recarregar } = usarDados('configuracoes', () => obter('configuracoes', '1'));
  if (erro) return <><Cabecalho titulo="Configurações" /><Falha erro={erro} tentar={recarregar} /></>;
  return <><Cabecalho titulo="Configurações" texto="O que vale para o site inteiro." />{dados ? <EditarConfiguracoes key={dados.atualizado_em} linha={dados} /> : <Carregando />}</>;
}

/** Aceita o perfil escrito de qualquer jeito (@nome, link inteiro) e guarda do jeito que o site usa. */
function arrumarRedes(v: Valores): Valores {
  const instagram = String(v.instagram ?? '').trim().replace(/^(https?:\/\/)?(www\.)?instagram\.com\//i, '').replace(/^@/, '').replace(/[/?#].*$/, '');
  const yt = String(v.youtube ?? '').trim();
  const youtube = !yt || /^https?:\/\//i.test(yt) ? yt : /youtu/i.test(yt) ? `https://${yt}` : `https://youtube.com/@${yt.replace(/^@/, '')}`;
  return { ...v, instagram, youtube, email: String(v.email ?? '').trim() };
}

function EditarConfiguracoes({ linha }: { linha: Linha }) {
  const [v, setV] = useState<Valores>(linha.dados);
  const [erros, setErros] = useState<Record<string, string>>({});
  const [ocupado, setOcupado] = useState(false);
  const mudou = JSON.stringify(v) !== JSON.stringify(linha.dados);
  const salvar = async () => {
    const e = validar(CONFIG.flatMap((g) => g.campos), v);
    setErros(e);
    if (Object.keys(e).length || ocupado) { avisar('Confira os campos marcados.', { erro: true }); return; }
    setOcupado(true);
    try { await alterar('configuracoes', linha.id, { dados: arrumarRedes(v) }, linha.atualizado_em); avisar('Configurações salvas.'); } catch (erro) { avisarErro(erro); }
    setOcupado(false);
  };
  return <><Grupos grupos={CONFIG} valores={v} erros={erros} aoMudar={(n) => { setV(n); setErros({}); }} /><BarraDeSalvar mudou={mudou} ocupado={ocupado} salvar={salvar} descartar={() => setV(linha.dados)} /></>;
}

// ---------------------------------------------------------------- histórico

const ACAO: Record<string, string> = { criou: 'criou', alterou: 'mudou', excluiu: 'excluiu' };
const FORA = new Set(['id', 'criado_em', 'atualizado_em', 'ordem', 'bytes']);
const PASSO = 150;

/** Nome dos departamentos e dos álbuns pelo id. O do departamento é também o id da função dele. */
type Nomes = Map<unknown, string>;

function valorLegivel(v: unknown, nomes: Nomes): string {
  if (v === null || v === undefined || v === '') return 'vazio';
  if (nomes.has(v)) return nomes.get(v)!;
  if (v === true) return 'sim';
  if (v === false) return 'não';
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v)) return `${dataPorExtenso(v)}, ${hora(v)}`;
  if (typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f-]{27}$/.test(v)) return 'outro item';
  const t = typeof v === 'object' ? JSON.stringify(v) : String(v);
  return t.length > 160 ? `${t.slice(0, 160)}…` : t;
}
const nomeDoCampo = (c: string) => (c === 'papel' ? 'função' : c === 'nivel' ? 'acesso' : c.replace(/_id$/, '').replace(/_/g, ' '));

/** Dentro de "conteudo" e "dados", mostra só as partes que mudaram. */
function mudancas(antes: Valores | null, depois: Valores | null, nomes: Nomes, prefixo = ''): { campo: string; de: string; para: string }[] {
  return Object.keys(depois ?? {}).filter((k) => !FORA.has(k)).flatMap((k) => {
    const [a, d] = [antes?.[k], depois![k]];
    if (JSON.stringify(a) === JSON.stringify(d)) return [];
    if (k === 'movimento') {
      const [de, para] = [porEscrito(a, nomes), porEscrito(d, nomes)];
      return [...new Set([...Object.keys(de), ...Object.keys(para)])].filter((c) => de[c] !== para[c]).map((c) => ({ campo: c, de: de[c] ?? 'igual aos outros', para: para[c] ?? 'igual aos outros' }));
    }
    if (a && d && typeof a === 'object' && typeof d === 'object' && !Array.isArray(a) && !Array.isArray(d)) return mudancas(a, d, nomes, `${prefixo}`);
    return [{ campo: prefixo + nomeDoCampo(k), de: valorLegivel(a, nomes), para: valorLegivel(d, nomes) }];
  });
}

/** Fotos e transições grava na mesma linha das Configurações. Pelo que mudou dá para dizer em qual das telas foi. */
const soMovimento = (i: Linha) => i.tabela === 'configuracoes' && Object.keys(i.depois?.dados ?? {}).every((k) => (k === 'movimento') !== (JSON.stringify(i.antes?.dados?.[k]) === JSON.stringify(i.depois!.dados[k])));

const LIGADAS = ['album_fotos', 'quiz_perguntas', 'departamento_equipe', 'escala_itens', 'permissoes'];
const oNivel = (v: Valores | null) => v && 'nivel' in v ? { ...v, nivel: NIVEIS[v.nivel as Nivel][1] } : v;

function Lote({ itens, nomes, desfazer }: { itens: Linha[]; nomes: Nomes; desfazer: (l: Linha[]) => void }) {
  const [aberto, setAberto] = useState(false);
  // O item principal é o que a pessoa mexeu; os outros foram junto. Numa exclusão, o que só perdeu a ligação não conta.
  const proprios = itens.filter((i) => !LIGADAS.includes(i.tabela));
  const principal = proprios.find((i) => i.acao === 'excluiu') ?? proprios[0] ?? itens[0];
  const resumo = (i: Linha) => {
    if (soMovimento(i)) return moduloDe('transicoes')!.nome;
    if (i.tabela !== 'permissoes') return i.resumo;
    const [papel, modulo] = i.registro_id.split(':');
    return `${nomes.get(papel) ?? 'Função excluída'}: ${moduloDe(modulo)?.nome ?? modulo}`;
  };
  const detalhes = itens.length === 1 && principal.acao === 'alterou' ? mudancas(...(principal.tabela === 'permissoes' ? [oNivel(principal.antes), oNivel(principal.depois)] as const : [principal.antes, principal.depois] as const), nomes) : [];
  const desfeito = itens.every((i) => i.desfeito_em);
  const semVolta = itens.some((i) => i.acao === 'excluiu' && ((i.tabela === 'midias' && i.antes?.origem === 'storage') || (i.tabela === 'materiais' && i.antes?.arquivo))) || itens.some((i) => i.tabela === 'perfis' && i.acao !== 'alterou');
  const soOrdem = itens.every((i) => i.acao === 'alterou' && Object.keys(i.depois ?? {}).every((k) => k === 'ordem' || k === 'numero'));
  const podeAbrir = !soOrdem && (detalhes.length > 0 || itens.length > 1);
  return (
    <li className="registro" data-desfeito={desfeito || undefined}>
      <div className="registro-topo">
        <time dateTime={principal.quando}>{hora(principal.quando)}</time>
        <p><b>{principal.quem_nome || 'O próprio site'}</b> {soOrdem ? 'mudou a ordem' : <>{ACAO[principal.acao]} <b>{resumo(principal) || NOME_DA_TABELA[principal.tabela]}</b>{itens.length > 1 && ` e mais ${itens.length - 1}`}</>} <small>{NOME_DA_TABELA[principal.tabela]}</small></p>
        {podeAbrir && <Botao estilo="texto" aria-expanded={aberto} onClick={() => setAberto(!aberto)}>{aberto ? 'Fechar' : 'O que mudou'}</Botao>}
        {desfeito ? <Marca>Desfeito</Marca> : semVolta ? null : <Botao icone="desfazer" onClick={() => desfazer(itens)}>Desfazer</Botao>}
      </div>
      {aberto && detalhes.length > 0 && <dl className="mudancas">{detalhes.map((d, i) => <div key={i}><dt>{d.campo}</dt><dd><del>{d.de}</del><ins>{d.para}</ins></dd></div>)}</dl>}
      {aberto && itens.length > 1 && <ul className="mudancas">{itens.slice(0, 40).map((i) => <li key={i.id}>{ACAO[i.acao]} {resumo(i) || 'item'} <small>({NOME_DA_TABELA[i.tabela] ?? i.tabela})</small></li>)}{itens.length > 40 && <li>e mais {itens.length - 40}</li>}</ul>}
    </li>
  );
}

export function Historico() {
  const [limite, setLimite] = useState(PASSO);
  const [tabela, setTabela] = useState('');
  const { dados, erro, recarregar } = usarDados(`auditoria:${tabela}:${limite}`, () => listar('auditoria', { filtro: tabela ? (q) => q.eq('tabela', tabela) : undefined, ordem: [['id', false]], limite }));
  const departamentos = usarTabela('departamentos');
  const albuns = usarTabela('albuns');
  const nomes = useMemo<Nomes>(() => new Map([...Object.entries(FUNCOES_FIXAS), ...(dados ?? []).filter((i) => i.tabela === 'departamentos' && i.antes?.nome).map((i) => [i.registro_id, i.antes.nome]), ...(departamentos ?? []).map((d) => [d.id, d.nome]), ...(albuns ?? []).map((a) => [a.id, a.titulo])] as [string, string][]), [dados, departamentos, albuns]);
  const lotes = useMemo(() => {
    const m = new Map<number, Linha[]>();
    for (const i of dados ?? []) m.set(i.lote, [...(m.get(i.lote) ?? []), i]);
    return [...m.values()];
  }, [dados]);
  const dias = useMemo(() => {
    const m = new Map<string, Linha[][]>();
    for (const l of lotes) { const d = dataPorExtenso(l[0].quando); m.set(d, [...(m.get(d) ?? []), l]); }
    return [...m];
  }, [lotes]);
  const voltar = async (itens: Linha[]) => {
    const p = itens[itens.length - 1];
    const texto = p.acao === 'criou' ? 'O que foi criado é excluído.' : p.acao === 'excluiu' ? 'O que foi excluído volta para o lugar.' : 'Volta a ficar como estava antes desta mudança.';
    if (!(await confirmar({ titulo: 'Desfazer esta ação?', texto: `${texto}${itens.length > 1 ? ` São ${itens.length} itens.` : ''}`, sim: 'Desfazer' }))) return;
    try { await desfazer(p.id); avisar('Desfeito.'); } catch (e) { avisarErro(e); }
  };
  return (
    <>
      <Cabecalho titulo="Histórico" texto="Tudo o que mudou nos últimos seis meses, quem mudou e quando. Mensagens e conversas dos grupos não entram aqui." />
      <div className="ferramentas"><select aria-label="Parte do site" value={tabela} onChange={(e) => { setTabela(e.target.value); setLimite(PASSO); }}><option value="">Tudo</option>{Object.entries(NOME_DA_TABELA).filter(([t]) => !['mensagens', 'solicitacoes_acesso'].includes(t)).sort((a, b) => a[1].localeCompare(b[1])).map(([t, n]) => <option key={t} value={t}>{n}</option>)}</select></div>
      {erro ? <Falha erro={erro} tentar={recarregar} /> : !dados ? <Carregando /> : !dados.length ? <Vazio titulo="Nada por aqui ainda" /> : dias.map(([dia, l]) => <section key={dia} className="dia"><h2>{dia}</h2><ul>{l.map((i) => <Lote key={i[0].lote} itens={i} nomes={nomes} desfazer={voltar} />)}</ul></section>)}
      {(dados?.length ?? 0) >= limite && <Botao onClick={() => setLimite(limite + PASSO)}>Mostrar mais</Botao>}
    </>
  );
}
