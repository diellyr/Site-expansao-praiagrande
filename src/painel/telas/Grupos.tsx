import { useEffect, useMemo, useState } from 'react';
import { dataPorExtenso, diasAte, hora } from '../../dominio/datas';
import { urlMidia } from '../../dominio/midia';
import { formatarTexto } from '../../dominio/texto';
import { usarAcesso } from '../acesso';
import { EscolherMidia } from '../Biblioteca';
import { banco } from '../cliente';
import { alterar, criar, excluir, invalidar, listar, rpc, traduzirErro, usarDados, type Linha } from '../dados';
import { Miniatura, usarMidias } from '../midias';
import { Elo, irPara } from '../rota';
import { avisar, avisarErro, Botao, BotaoIcone, Cabecalho, Carregando, confirmar, Dialogo, Falha, Marca, Vazio } from '../ui';

interface Pessoa { id: string; nome: string; papel: string; integrante_id: string | null; foto_id: string | null }
const usarPessoas = () => usarDados('perfis:pessoas', () => rpc<Pessoa[]>('pessoas')).dados;
const usarGrupos = () => usarDados('grupos', () => listar('grupos', { ordem: [['ordem', true], ['nome', true]] }));
const usarMembros = () => usarDados('grupo_membros', () => listar('grupo_membros', { ordem: [['criado_em', true]] }));

/** Entradas e saídas não têm id próprio: a chave é o grupo e a pessoa. */
async function entrar(grupo: string, perfil: string) {
  const { error } = await banco.from('grupo_membros').insert({ grupo_id: grupo, perfil_id: perfil });
  if (error) throw traduzirErro(error);
  invalidar('grupo_membros', 'grupos', 'grupo_posts');
}
async function sair(grupo: string, perfil: string) {
  const { error } = await banco.from('grupo_membros').delete().eq('grupo_id', grupo).eq('perfil_id', perfil);
  if (error) throw traduzirErro(error);
  invalidar('grupo_membros', 'grupos', 'grupo_posts');
}

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

export function Grupos() {
  const a = usarAcesso();
  const { dados, erro, recarregar } = usarGrupos();
  const membros = usarMembros().dados;
  const [ocupado, setOcupado] = useState('');
  const participar = async (g: Linha) => {
    setOcupado(g.id);
    try { await entrar(g.id, a.perfil.id); avisar(`Você entrou em ${g.nome}.`); irPara(`grupos/${g.id}`); } catch (e) { avisarErro(e); }
    setOcupado('');
  };
  return (
    <>
      <Cabecalho titulo="Grupos" texto="Espaços de conversa da mocidade. Cada grupo tem um mural só de quem participa.">{a.nivel('grupos') === 2 && <Botao estilo="forte" para="grupos/novo">Novo grupo</Botao>}</Cabecalho>
      {erro ? <Falha erro={erro} tentar={recarregar} /> : !dados || !membros ? <Carregando /> : !dados.length ? <Vazio titulo="Nenhum grupo aberto"><p>Quando a liderança criar um, ele aparece aqui.</p></Vazio> : (
        <ul className="grupos">
          {dados.map((g) => {
            const dele = membros.filter((m) => m.grupo_id === g.id);
            const dentro = dele.some((m) => m.perfil_id === a.perfil.id);
            const abre = dentro || a.nivel('grupos') === 2;
            return (
              <li key={g.id}>
                {g.capa_id && <Miniatura id={g.capa_id} largura={960} />}
                <div>
                  <h2>{abre ? <Elo para={`grupos/${g.id}`}>{g.nome}</Elo> : g.nome}</h2>
                  {g.descricao && <p>{g.descricao}</p>}
                  <p className="linha-marcas">{dentro && <Marca tom="ouro">Você participa</Marca>}{!g.publicado && <Marca tom="preto">Desligado</Marca>}{!g.aberto && <Marca>Só convidados</Marca>}{abre && dele.length > 0 && <small>{plural(dele.length, 'pessoa', 'pessoas')}</small>}</p>
                  <div className="acoes">{abre && <Botao para={`grupos/${g.id}`} estilo="forte">Abrir o mural</Botao>}{!dentro && g.aberto && g.publicado && <Botao estilo={abre ? 'texto' : 'forte'} ocupado={ocupado === g.id} onClick={() => participar(g)}>Participar</Botao>}</div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

const quando = (d: string) => { const n = -diasAte(d); return n === 0 ? `hoje, ${hora(d)}` : n === 1 ? `ontem, ${hora(d)}` : dataPorExtenso(d); };

function Escrever({ grupo, resposta, inicio, aoTerminar, rotulo }: { grupo: string; resposta?: string; inicio?: Linha; aoTerminar?: () => void; rotulo: string }) {
  const podeFoto = usarAcesso().nivel('midias') === 2 && !resposta;
  const { perfil } = usarAcesso();
  const [texto, setTexto] = useState(inicio?.texto ?? '');
  const [foto, setFoto] = useState<string | null>(inicio?.midia_id ?? null);
  const [escolher, setEscolher] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const enviar = async () => {
    if (!texto.trim() || ocupado) return;
    setOcupado(true);
    try {
      if (inicio) await alterar('grupo_posts', inicio.id, { texto: texto.trim(), midia_id: foto });
      else await criar('grupo_posts', { grupo_id: grupo, resposta_a: resposta ?? null, autor_id: perfil.id, texto: texto.trim(), midia_id: foto });
      if (!inicio) { setTexto(''); setFoto(null); }
      aoTerminar?.();
    } catch (e) { avisarErro(e); }
    setOcupado(false);
  };
  return (
    <form className="escrever" onSubmit={(e) => { e.preventDefault(); enviar(); }}>
      <textarea aria-label={rotulo} placeholder={rotulo} rows={resposta ? 2 : 3} maxLength={5000} value={texto} autoFocus={Boolean(aoTerminar)} onChange={(e) => setTexto(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) enviar(); }} />
      {foto && <Miniatura id={foto} largura={480} />}
      <div className="acoes">
        <Botao estilo={resposta || inicio ? 'linha' : 'forte'} type="submit" ocupado={ocupado} disabled={!texto.trim()}>{inicio ? 'Salvar' : resposta ? 'Responder' : 'Publicar no mural'}</Botao>
        {podeFoto && <Botao estilo="texto" icone="foto" onClick={() => (foto ? setFoto(null) : setEscolher(true))}>{foto ? 'Tirar a foto' : 'Colocar foto'}</Botao>}
        {aoTerminar && <Botao estilo="texto" onClick={aoTerminar}>Cancelar</Botao>}
      </div>
      {escolher && <EscolherMidia aoEscolher={([id]) => setFoto(id)} aoFechar={() => setEscolher(false)} />}
    </form>
  );
}

function Recado({ p, respostas, pessoas, modera, grupo, participa }: { p: Linha; respostas?: Linha[]; pessoas: Map<string, Pessoa>; modera: boolean; grupo: string; participa: boolean }) {
  const eu = usarAcesso().perfil.id;
  const { mapa } = usarMidias();
  const [modo, setModo] = useState<'editar' | 'responder' | null>(null);
  const autor = pessoas.get(p.autor_id);
  const foto = p.midia_id ? mapa.get(p.midia_id) : undefined;
  const apagar = async () => {
    if (!(await confirmar({ titulo: 'Excluir este recado?', texto: respostas?.length ? 'As respostas vão junto.' : 'Ele sai do mural de vez.', sim: 'Excluir', perigo: true }))) return;
    try { await excluir('grupo_posts', p.id); } catch (e) { avisarErro(e); }
  };
  return (
    <li className="recado-mural" data-fixado={p.fixado || undefined}>
      <Miniatura id={autor?.foto_id} letra={autor?.nome || p.autor_nome} className="retrato" />
      <div>
        <header><b>{autor?.nome || p.autor_nome}</b><small>{quando(p.criado_em)}</small>{p.fixado && <Marca tom="ouro">Fixado</Marca>}</header>
        {modo === 'editar' ? <Escrever grupo={grupo} inicio={p} rotulo="Recado" aoTerminar={() => setModo(null)} /> : (
          <>
            <div className="texto" dangerouslySetInnerHTML={{ __html: formatarTexto(p.texto, 'h4') }} />
            {foto && <a href={urlMidia(foto, 1600)} target="_blank" rel="noopener"><img className="recado-foto" src={urlMidia(foto, 960)} alt={foto.alt} loading="lazy" /></a>}
            <div className="recado-acoes">
              {respostas && participa && <button type="button" onClick={() => setModo('responder')}>Responder</button>}
              {p.autor_id === eu && <button type="button" onClick={() => setModo('editar')}>Editar</button>}
              {modera && respostas && <button type="button" onClick={() => alterar('grupo_posts', p.id, { fixado: !p.fixado }).catch(avisarErro)}>{p.fixado ? 'Soltar' : 'Fixar'}</button>}
              {(p.autor_id === eu || modera) && <button type="button" onClick={apagar}>Excluir</button>}
            </div>
          </>
        )}
        {respostas && respostas.length > 0 && <ul className="mural respostas">{respostas.map((r) => <Recado key={r.id} p={r} pessoas={pessoas} modera={modera} grupo={grupo} participa={participa} />)}</ul>}
        {modo === 'responder' && <Escrever grupo={grupo} resposta={p.id} rotulo="Sua resposta" aoTerminar={() => setModo(null)} />}
      </div>
    </li>
  );
}

function Participantes({ grupo, membros, pessoas, aoFechar }: { grupo: Linha; membros: Linha[]; pessoas: Pessoa[]; aoFechar: () => void }) {
  const cuida = usarAcesso().nivel('grupos') === 2;
  const [nova, setNova] = useState('');
  const dentro = new Set(membros.map((m) => m.perfil_id));
  const moderar = async (m: Linha) => {
    const { error } = await banco.from('grupo_membros').update({ moderador: !m.moderador }).eq('grupo_id', grupo.id).eq('perfil_id', m.perfil_id);
    if (error) avisarErro(traduzirErro(error)); else invalidar('grupo_membros');
  };
  return (
    <Dialogo titulo={plural(membros.length, 'participante', 'participantes')} aoFechar={aoFechar}>
      {cuida && <div className="nova-pessoa"><div className="campo"><label htmlFor="gm-nova">Colocar alguém no grupo</label><select id="gm-nova" value={nova} onChange={(e) => setNova(e.target.value)}><option value="">Escolha</option>{pessoas.filter((p) => !dentro.has(p.id)).map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}</select></div><Botao icone="mais" disabled={!nova} onClick={() => entrar(grupo.id, nova).then(() => setNova(''), avisarErro)}>Colocar</Botao></div>}
      <ul className="linhas simples">
        {membros.map((m) => {
          const p = pessoas.find((x) => x.id === m.perfil_id);
          return <li key={m.perfil_id}><div className="linha"><Miniatura id={p?.foto_id} letra={p?.nome ?? '?'} className="retrato" /><span className="linha-texto"><b>{p?.nome ?? 'Sem acesso ao painel'}</b></span>{cuida ? <label className="chave"><input type="checkbox" role="switch" checked={m.moderador} onChange={() => moderar(m)} /><span>Modera</span></label> : m.moderador && <Marca tom="ouro">Modera</Marca>}</div>{cuida && <BotaoIcone icone="fechar" rotulo={`Tirar ${p?.nome ?? 'pessoa'} do grupo`} onClick={() => sair(grupo.id, m.perfil_id).catch(avisarErro)} />}</li>;
        })}
      </ul>
    </Dialogo>
  );
}

export function Mural({ id }: { id: string }) {
  const a = usarAcesso();
  const grupos = usarGrupos();
  const membros = usarMembros().dados;
  const pessoas = usarPessoas();
  const { dados: posts, erro } = usarDados(`grupo_posts:${id}`, () => listar('grupo_posts', { filtro: (q) => q.eq('grupo_id', id), ordem: [['criado_em', false]] }));
  const [participantes, setParticipantes] = useState(false);
  const porId = useMemo(() => new Map((pessoas ?? []).map((p) => [p.id, p])), [pessoas]);
  // Conversa viva: confere recados novos enquanto a tela está aberta.
  useEffect(() => {
    const t = setInterval(() => { if (!document.hidden) invalidar('grupo_posts'); }, 20_000);
    return () => clearInterval(t);
  }, []);
  const g = grupos.dados?.find((x) => x.id === id);
  const voltar = { para: 'grupos', rotulo: 'Grupos' };
  if (erro || grupos.erro) return <><Cabecalho titulo="Grupos" voltar={voltar} /><Falha erro={(erro ?? grupos.erro)!} /></>;
  if (!grupos.dados || !membros || !posts || !pessoas) return <Carregando />;
  if (!g) return <><Cabecalho titulo="Grupos" voltar={voltar} /><Vazio titulo="Este grupo não está aberto para você" /></>;
  const dele = membros.filter((m) => m.grupo_id === id);
  const eu = dele.find((m) => m.perfil_id === a.perfil.id);
  const cuida = a.nivel('grupos') === 2;
  const modera = cuida || Boolean(eu?.moderador);
  const principais = posts.filter((p) => !p.resposta_a).sort((x, y) => Number(y.fixado) - Number(x.fixado));
  return (
    <>
      <Cabecalho titulo={g.nome} texto={g.descricao} voltar={voltar}>
        <Botao onClick={() => setParticipantes(true)}>{plural(dele.length, 'participante', 'participantes')}</Botao>
        {cuida && <Botao icone="lapis" para={`grupos/${id}/editar`}>Editar grupo</Botao>}
        {eu ? <Botao estilo="texto" onClick={async () => { if (await confirmar({ titulo: 'Sair do grupo?', texto: g.aberto ? 'Você pode voltar quando quiser.' : 'Para voltar, alguém da liderança precisa colocar você de novo.', sim: 'Sair' })) sair(id, a.perfil.id).then(() => irPara('grupos'), avisarErro); }}>Sair do grupo</Botao> : <Botao onClick={() => entrar(id, a.perfil.id).catch(avisarErro)}>Participar</Botao>}
      </Cabecalho>
      <div className="mural-coluna">
        {(eu || cuida) && <Escrever grupo={id} rotulo="Escreva um recado, um pedido de oração ou uma palavra" />}
        {!principais.length ? <Vazio titulo="O mural está em branco"><p>Escreva o primeiro recado.</p></Vazio>
          : <ul className="mural">{principais.map((p) => <Recado key={p.id} p={p} respostas={posts.filter((r) => r.resposta_a === p.id).reverse()} pessoas={porId} modera={modera} grupo={id} participa={Boolean(eu) || cuida} />)}</ul>}
      </div>
      {participantes && <Participantes grupo={g} membros={dele} pessoas={pessoas} aoFechar={() => setParticipantes(false)} />}
    </>
  );
}
