import { Component, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import palavra from '../marca/palavra.svg?raw';
import { Acesso, ContextoAcesso, usarAcesso, type DadosDeAcesso } from './acesso';
import { BibliotecaInteira } from './Biblioteca';
import { MODULOS, moduloDe, SECOES } from './catalogo';
import { banco } from './cliente';
import { ErroDeDados, invalidar, rpc, traduzirErro } from './dados';
import { RECURSOS } from './recursos';
import { Elo, usarRota } from './rota';
import { Configuracoes, Historico, NovoUsuario, Permissoes, Usuario, Usuarios } from './telas/Administracao';
import { Edicao } from './telas/Edicao';
import { Grupos, Mural } from './telas/Grupos';
import { Inicio, usarResumo, type Resumo } from './telas/Inicio';
import { Lista } from './telas/Lista';
import { Mensagens } from './telas/Mensagens';
import { Menu } from './telas/Menu';
import { Avisos, Escalas, Ideias } from './telas/Mocidade';
import { Observabilidade } from './telas/Observabilidade';
import { Perfil, TrocarSenha } from './telas/Perfil';
import { SaudeDoBanco } from './telas/SaudeDoBanco';
import { Transicoes } from './telas/Transicoes';
import { Botao, BotaoIcone, Cabecalho, Confirmacao, Icone, Recados, Vazio } from './ui';

const Marca = () => <span className="palavra" role="img" aria-label="Expansão Praia Grande" dangerouslySetInnerHTML={{ __html: palavra }} />;

/** Logotipo com a versão no ar embaixo, no canto superior esquerdo do painel. */
const Identidade = ({ children }: { children: ReactNode }) => <div className="identidade">{children}<small>Versão {__VERSAO__}</small></div>;

const cookieDeEdicao = (ligar: boolean) => {
  document.cookie = `expansao-editando=${ligar ? '1' : ''}; path=/; max-age=${ligar ? 31_536_000 : 0}; samesite=lax${location.protocol === 'https:' ? '; secure' : ''}`;
};

/** Apaga a sessão deste aparelho antes de ir para a entrada: sem isso as duas páginas ficariam se mandando de volta. */
async function irParaEntrada(voltar: boolean) {
  await banco.auth.signOut({ scope: 'local' }).catch(() => {});
  localStorage.removeItem('expansao-acesso');
  cookieDeEdicao(false);
  location.replace(voltar && location.pathname !== '/painel' ? `/entrar?para=${encodeURIComponent(location.pathname)}` : '/entrar');
}

const SESSAO_ACABOU = new Set(['PGRST301', 'PGRST303', 'sem_sessao']);

async function buscarAcesso(): Promise<DadosDeAcesso | null> {
  const { data, error } = await banco.auth.getSession();
  if (error) throw traduzirErro({ message: error.message });
  if (!data.session) throw new ErroDeDados('A sua sessão terminou.', 'sem_sessao');
  return rpc<DadosDeAcesso | null>('meu_acesso');
}

export default function Painel() {
  const [dados, setDados] = useState<DadosDeAcesso | null | undefined>();
  const [erro, setErro] = useState<ErroDeDados | null>(null);
  const abrir = useCallback(async () => {
    try {
      const d = await buscarAcesso();
      setErro(null);
      setDados((antes) => (JSON.stringify(antes) === JSON.stringify(d) ? antes : d));
    } catch (e) {
      const falha = traduzirErro(e as ErroDeDados);
      if (SESSAO_ACABOU.has(falha.codigo)) irParaEntrada(true); else setErro(falha);
    }
  }, []);
  const sair = useCallback(() => { irParaEntrada(false); }, []);

  useEffect(() => {
    abrir();
    const { data } = banco.auth.onAuthStateChange((evento) => { if (evento === 'SIGNED_OUT') location.replace('/entrar'); });
    // Se um administrador mudar as permissões, a tela acompanha quando a pessoa volta para esta aba.
    const voltou = () => { if (!document.hidden) abrir(); };
    document.addEventListener('visibilitychange', voltou);
    return () => { data.subscription.unsubscribe(); document.removeEventListener('visibilitychange', voltou); };
  }, [abrir]);

  const acesso = useMemo(() => (dados ? new Acesso(dados, abrir, sair) : null), [dados, abrir, sair]);
  useEffect(() => { if (acesso) cookieDeEdicao(acesso.perfil.status === 'ativo' && !acesso.perfil.precisa_trocar_senha && acesso.editaOSite); }, [acesso]);

  if (dados === undefined) {
    return erro ? <Porta titulo="Não consegui abrir o painel"><p className="guia">{erro.message}</p><div className="acoes"><Botao estilo="forte" onClick={abrir}>Tentar de novo</Botao><Botao estilo="texto" onClick={sair}>Sair</Botao></div></Porta>
      : <div className="abrindo preto" role="status"><Marca /><span className="so-leitor">Abrindo o painel</span></div>;
  }
  if (!acesso) return <Porta titulo="Conta não encontrada"><p className="guia">Esta conta não existe mais. Você pode criar outra na página de entrada.</p><Botao estilo="forte" onClick={sair}>Voltar para a entrada</Botao></Porta>;
  if (acesso.perfil.status === 'bloqueado') return <Porta titulo="Acesso bloqueado"><p className="guia">O seu acesso está suspenso. Se isso não era esperado, fale com um administrador.</p><Botao estilo="forte" onClick={sair}>Sair</Botao></Porta>;
  if (acesso.perfil.status === 'pendente') return <Porta titulo={`Quase lá, ${acesso.primeiroNome}.`}><p className="guia">A sua conta foi criada e está esperando a aprovação de um administrador. Depois disso, é só entrar com o mesmo e-mail e a mesma senha.</p><div className="acoes"><Botao estilo="forte" onClick={abrir}>Conferir de novo</Botao><Botao estilo="texto" onClick={sair}>Sair</Botao></div></Porta>;
  if (acesso.perfil.precisa_trocar_senha) {
    return <Porta titulo={`Que bom ter você aqui, ${acesso.primeiroNome}.`}><p className="guia">Antes de começar, escolha a sua senha. A provisória deixa de valer.</p><TrocarSenha botao="Salvar e entrar" aoTrocar={() => { invalidar(); abrir(); }} /></Porta>;
  }
  return <ContextoAcesso.Provider value={acesso}><Casca /><Confirmacao /><Recados /></ContextoAcesso.Provider>;
}

/** Telas de antes de entrar: senha nova, acesso pendente ou bloqueado. */
function Porta({ titulo, children }: { titulo: string; children: ReactNode }) {
  useEffect(() => { document.title = `${titulo} | Painel da Expansão`; }, [titulo]);
  return <main className="porta-painel"><div className="ouro"><Marca /><h1>{titulo}</h1></div><div className="branco">{children}</div></main>;
}

// ---------------------------------------------------------------- casca

const CONTAS: Record<string, (r: Resumo) => number> = { mensagens: (r) => r.mensagens, testemunhos: (r) => r.testemunhos, ideias: (r) => r.ideias, usuarios: (r) => r.contas + r.solicitacoes, escalas: (r) => r.escalas };
const RESERVA = ['eventos', 'escalas', 'avisos', 'grupos', 'materiais', 'ideias'];

function usarModulos() {
  const a = usarAcesso();
  return MODULOS.filter((m) => a.nivel(m.chave) >= (m.semVer ? 2 : 1));
}

function Navegacao({ aoIr }: { aoIr?: () => void }) {
  const modulos = usarModulos();
  const resumo = usarResumo();
  const { partes } = usarRota();
  const a = usarAcesso();
  const item = (chave: string, nome: string, total = 0) => (
    <li key={chave}><Elo para={chave} onClick={aoIr} aria-current={(partes[0] ?? '') === chave ? 'page' : undefined}><span>{nome}</span>{total > 0 && <b className="conta">{total}</b>}</Elo></li>
  );
  return (
    <>
      <nav aria-label="Painel">
        <ul>{item('', 'Início')}</ul>
        {SECOES.map((s) => { const itens = modulos.filter((m) => m.secao === s); return itens.length > 0 && <div key={s}><h2>{s}</h2><ul>{itens.map((m) => item(m.chave, m.nome, resumo && CONTAS[m.chave]?.(resumo)))}</ul></div>; })}
      </nav>
      <div className="quem-sou">
        <Elo para="perfil" onClick={aoIr} aria-current={partes[0] === 'perfil' ? 'page' : undefined}><b>{a.perfil.nome}</b><small>{a.funcao}</small></Elo>
        <button type="button" onClick={a.sair}>Sair</button>
      </div>
    </>
  );
}

function Casca() {
  const [menu, setMenu] = useState(false);
  const { partes } = usarRota();
  const a = usarAcesso();
  const modulos = usarModulos();
  // Nas mensagens a lista continua aberta ao lado, então a tela não recomeça a cada escolha.
  const chave = partes[0] === 'mensagens' ? 'mensagens' : partes.join('/');
  const principal = useRef<HTMLElement>(null);
  const primeira = useRef(true);
  const gaveta = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (primeira.current) { primeira.current = false; return; }
    principal.current?.focus({ preventScroll: true });
  }, [chave]);
  // Com muitos menus, o item aberto pode estar fora da vista na barra lateral.
  useEffect(() => { document.querySelector('.lateral nav [aria-current]')?.scrollIntoView({ block: 'nearest' }); }, [partes[0]]);
  useEffect(() => { if (menu) gaveta.current?.showModal(); else gaveta.current?.close(); }, [menu]);
  const atalhos = [...new Set([...(a.admin ? ['eventos', 'paginas', 'mensagens'] : ['escalas', 'grupos', 'avisos']), ...RESERVA])].map((c) => modulos.find((m) => m.chave === c)).filter((m) => m !== undefined).slice(0, 3);
  return (
    <div className="casca">
      <a className="pular" href="#conteudo">Pular para o conteúdo</a>
      <aside className="lateral preto"><Identidade><a href="/" title="Ver o site"><Marca /></a></Identidade><Navegacao /></aside>
      <header className="alto preto"><Identidade><Elo para=""><Marca /></Elo></Identidade><a href="/" target="_blank" rel="noopener">Ver o site</a></header>
      <main id="conteudo" className="conteudo papel" ref={principal} tabIndex={-1}><Protecao key={chave}><Tela /></Protecao></main>
      <nav className="baixo preto" aria-label="Atalhos">
        <Elo para="" aria-current={!partes[0] ? 'page' : undefined}>Início</Elo>
        {atalhos.map((m) => <Elo key={m.chave} para={m.chave} aria-current={partes[0] === m.chave ? 'page' : undefined}>{m.nome}</Elo>)}
        <button type="button" onClick={() => setMenu(true)} aria-haspopup="dialog"><Icone nome="menu" />Menu</button>
      </nav>
      <dialog ref={gaveta} className="gaveta preto" aria-label="Menu do painel" onClose={() => setMenu(false)}><div className="gaveta-topo"><Identidade><Marca /></Identidade><BotaoIcone icone="fechar" rotulo="Fechar o menu" onClick={() => setMenu(false)} /></div>{menu && <Navegacao aoIr={() => setMenu(false)} />}</dialog>
    </div>
  );
}

function Tela() {
  const { partes: [modulo, id, acao], busca } = usarRota();
  const a = usarAcesso();
  if (!modulo) return <Inicio />;
  if (modulo === 'perfil') return <Perfil />;
  const m = moduloDe(modulo);
  if (!m) return <><Cabecalho titulo="Tela não encontrada" /><Vazio titulo="Este endereço não existe no painel"><Botao para="">Voltar para o início</Botao></Vazio></>;
  const nivel = a.nivel(modulo);
  if (nivel < (m.semVer || id === 'novo' ? 2 : 1)) return <><Cabecalho titulo={m.nome} /><Vazio titulo="Acesso restrito"><p>O seu acesso não inclui esta parte do painel. Se você precisa dela, fale com um administrador.</p><Botao para="">Voltar para o início</Botao></Vazio></>;
  if (modulo === 'menu') return <Menu />;
  if (modulo === 'midias') return <><Cabecalho titulo="Biblioteca de mídia" texto="Todas as fotos, músicas e arquivos do site. Toque em um para ver detalhes, trocar a descrição ou excluir." /><BibliotecaInteira /></>;
  if (modulo === 'mensagens') return <Mensagens id={id} />;
  if (modulo === 'usuarios') return id === 'novo' ? <NovoUsuario /> : id && id !== 'pedidos' ? <Usuario id={id} /> : <Usuarios aba={id === 'pedidos' ? 'pedidos' : 'pessoas'} />;
  if (modulo === 'permissoes') return <Permissoes />;
  if (modulo === 'configuracoes') return <Configuracoes />;
  if (modulo === 'historico') return <Historico />;
  if (modulo === 'observabilidade') return <Observabilidade />;
  if (modulo === 'saude') return <SaudeDoBanco />;
  if (modulo === 'transicoes') return <Transicoes />;
  if (modulo === 'grupos' && !id) return <Grupos />;
  if (modulo === 'grupos' && id !== 'novo' && !(acao === 'editar' && nivel === 2)) return <Mural id={id} />;
  if (nivel === 1 && modulo === 'escalas') return <Escalas />;
  if (nivel === 1 && modulo === 'avisos') return <Avisos />;
  if (nivel === 1 && modulo === 'ideias') return <Ideias />;
  const recurso = RECURSOS[modulo];
  return id ? <Edicao key={`${id}?${busca}`} recurso={recurso} id={id} busca={busca} /> : <Lista recurso={recurso} />;
}

/** Um erro em uma tela não derruba o painel inteiro. */
class Protecao extends Component<{ children: ReactNode }, { quebrou: boolean }> {
  state = { quebrou: false };
  static getDerivedStateFromError() { return { quebrou: true }; }
  componentDidCatch(e: unknown) { console.error(e); }
  render() {
    return this.state.quebrou ? <Vazio titulo="Algo deu errado nesta tela"><p>O que você já tinha salvo continua guardado.</p><Botao onClick={() => location.reload()}>Abrir de novo</Botao></Vazio> : this.props.children;
  }
}
