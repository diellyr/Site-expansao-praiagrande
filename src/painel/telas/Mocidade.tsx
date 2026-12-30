import { useState } from 'react';
import { dataPorExtenso, diaDaSemana, hora } from '../../dominio/datas';
import { formatarTexto, textoPuro } from '../../dominio/texto';
import { usarAcesso } from '../acesso';
import { invalidar, listar, rpc, usarDados, usarTabela, type Linha } from '../dados';
import { Miniatura } from '../midias';
import { RESPOSTAS, textoDaEscala } from '../recursos/Extras';
import { avisar, avisarErro, Botao, Cabecalho, Carregando, copiar, Dialogo, Falha, Marca, Vazio } from '../ui';
import { BlocoData } from './Lista';

const Texto = ({ children }: { children: string }) => <div className="texto" dangerouslySetInnerHTML={{ __html: formatarTexto(children, 'h3') }} />;

// ---------------------------------------------------------------- avisos

export function usarAvisos() {
  return usarDados('avisos:meus', () => listar('avisos', { filtro: (q) => q.eq('publicado', true).or(`expira_em.is.null,expira_em.gt.${new Date().toISOString()}`), ordem: [['fixado', false], ['criado_em', false]], limite: 30 }));
}

export function CartaoAviso({ aviso: a, departamento }: { aviso: Linha; departamento?: string }) {
  return (
    <article className="aviso-cartao" data-fixado={a.fixado || undefined}>
      <h3>{a.titulo}</h3>
      {a.texto && <Texto>{a.texto}</Texto>}
      <p className="miudo">{dataPorExtenso(a.criado_em)}{departamento && ` · ${departamento}`}{a.visibilidade === 'departamentos' && ' · só departamentos'}</p>
    </article>
  );
}

/** Para quem recebe avisos mas não escreve. */
export function Avisos() {
  const { dados, erro, recarregar } = usarAvisos();
  const departamentos = usarTabela('departamentos');
  return (
    <>
      <Cabecalho titulo="Avisos" texto="Os recados da liderança para você." />
      {erro ? <Falha erro={erro} tentar={recarregar} /> : !dados ? <Carregando /> : !dados.length ? <Vazio titulo="Nenhum aviso"><p>Quando a liderança escrever, o recado aparece aqui.</p></Vazio>
        : <div className="avisos">{dados.map((a) => <CartaoAviso key={a.id} aviso={a} departamento={departamentos?.find((d) => d.id === a.departamento_id)?.nome} />)}</div>}
    </>
  );
}

// ---------------------------------------------------------------- escalas

function NaoPosso({ item, aoFechar }: { item: Linha; aoFechar: () => void }) {
  const [motivo, setMotivo] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const enviar = async () => { setOcupado(true); if (await responder(item.id, 'nao_posso', motivo)) aoFechar(); setOcupado(false); };
  return (
    <Dialogo titulo="Não vai poder servir?" aoFechar={aoFechar} pe={<Botao estilo="forte" ocupado={ocupado} onClick={enviar}>Avisar a liderança</Botao>}>
      <div className="campo"><label htmlFor="motivo">Quer contar o motivo?</label><textarea id="motivo" rows={3} maxLength={300} value={motivo} onChange={(e) => setMotivo(e.target.value)} /><p className="ajuda">Se preferir, deixe em branco.</p></div>
    </Dialogo>
  );
}

async function responder(item: string, resposta: 'confirmado' | 'nao_posso', motivo = ''): Promise<boolean> {
  try {
    await rpc('responder_escala', { p_item: item, p_resposta: resposta, p_motivo: motivo });
    invalidar('escala_itens', 'escalas', 'resumo');
    avisar(resposta === 'confirmado' ? 'Presença confirmada. Deus abençoe!' : 'A liderança vai ver o seu recado.');
    return true;
  } catch (e) { avisarErro(e); return false; }
}

export function Responder({ item }: { item: Linha }) {
  const [abrir, setAbrir] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const confirmar = async () => { setOcupado(true); await responder(item.id, 'confirmado'); setOcupado(false); };
  return (
    <div className="responder">
      {item.resposta === 'confirmado' ? <Marca tom="ouro">Você confirmou</Marca> : item.resposta === 'nao_posso' ? <Marca tom="vermelho">Você avisou que não pode</Marca> : null}
      {item.resposta !== 'confirmado' && <Botao estilo={item.resposta === 'pendente' ? 'forte' : 'linha'} ocupado={ocupado} onClick={confirmar}>{item.resposta === 'pendente' ? 'Vou servir' : 'Mudei de ideia: vou'}</Botao>}
      {item.resposta !== 'nao_posso' && <Botao estilo="texto" onClick={() => setAbrir(true)}>Não vou poder</Botao>}
      {abrir && <NaoPosso item={item} aoFechar={() => setAbrir(false)} />}
    </div>
  );
}

/** Próximas escalas em que a pessoa conectada está. */
export function usarMinhasEscalas() {
  const { perfil } = usarAcesso();
  return usarDados(perfil.integrante_id ? 'escala_itens:minhas' : null, async () => {
    const itens = await listar('escala_itens', { campos: '*, escalas!inner(*)', filtro: (q) => q.eq('integrante_id', perfil.integrante_id!).eq('escalas.publicado', true).gt('escalas.inicio', new Date().toISOString()) });
    return itens.sort((a, b) => a.escalas.inicio.localeCompare(b.escalas.inicio));
  });
}

export function MinhaEscala({ item }: { item: Linha }) {
  const e = item.escalas;
  return (
    <article className="minha-escala" data-resposta={item.resposta}>
      <BlocoData quando={e.inicio} />
      <div><h3>{e.titulo}</h3><p>{diaDaSemana(e.inicio)}, {hora(e.inicio)}{item.funcao && <>. Você serve em: <b>{item.funcao}</b></>}</p><Responder item={item} /></div>
    </article>
  );
}

/** Para quem está na escala mas não monta: as próximas, com a própria em destaque. */
export function Escalas() {
  const { perfil } = usarAcesso();
  const { dados, erro, recarregar } = usarDados('escalas:proximas', () => listar('escalas', { campos: '*, escala_itens(*)', filtro: (q) => q.eq('publicado', true).gt('inicio', new Date(Date.now() - 12 * 3_600_000).toISOString()), ordem: [['inicio', true]] }));
  const pessoas = usarTabela('integrantes', [['nome', true]]);
  const departamentos = usarTabela('departamentos');
  const nomeDe = (m: Linha) => m.nome || pessoas?.find((p) => p.id === m.integrante_id)?.nome || 'Sem nome';
  return (
    <>
      <Cabecalho titulo="Escalas" texto="Quem serve em cada encontro. Confirme a sua para a liderança se organizar." />
      {!perfil.integrante_id && <p className="recado-fixo">O seu acesso ainda não está ligado ao seu nome na lista de integrantes. Peça para um administrador fazer isso, e as suas escalas aparecem aqui.</p>}
      {erro ? <Falha erro={erro} tentar={recarregar} /> : !dados || !pessoas ? <Carregando /> : !dados.length ? <Vazio titulo="Nenhuma escala marcada"><p>Quando a liderança montar a próxima, ela aparece aqui.</p></Vazio> : (
        <div className="escalas">
          {dados.map((e) => {
            const itens = [...(e.escala_itens as Linha[])].sort((a, b) => a.ordem - b.ordem);
            const minha = itens.find((i) => i.integrante_id && i.integrante_id === perfil.integrante_id);
            const departamento = departamentos?.find((d) => d.id === e.departamento_id)?.nome;
            return (
              <article key={e.id} className="escala" data-minha={minha ? '' : undefined}>
                <BlocoData quando={e.inicio} />
                <div className="escala-dentro">
                  <h2>{e.titulo}</h2>
                  <p className="miudo">{diaDaSemana(e.inicio)}, {hora(e.inicio)}{departamento && ` · ${departamento}`}</p>
                  {minha && Date.parse(e.inicio) > Date.now() && <Responder item={minha} />}
                  <ul className="escalados">
                    {itens.map((i) => <li key={i.id} data-eu={i === minha || undefined}><Miniatura id={pessoas.find((p) => p.id === i.integrante_id)?.foto_id} letra={nomeDe(i)} className="retrato" /><span><b>{nomeDe(i)}</b><small>{i.funcao}</small></span>{i.resposta !== 'pendente' && <Marca tom={RESPOSTAS[i.resposta].tom}>{RESPOSTAS[i.resposta].nome}</Marca>}</li>)}
                  </ul>
                  {e.observacoes && <Texto>{e.observacoes}</Texto>}
                  <Botao icone="copiar" estilo="texto" onClick={() => copiar(textoDaEscala(e, itens.map((i) => ({ nome: nomeDe(i), funcao: i.funcao }))), 'Escala copiada.')}>Copiar escala</Botao>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </>
  );
}

// ---------------------------------------------------------------- ideias

export const SITUACAO_DA_IDEIA: Record<string, string> = { nova: 'Nova', em_analise: 'Em análise', aprovada: 'Aprovada', realizada: 'Realizada', arquivada: 'Arquivada' };

function NovaIdeia({ aoFechar }: { aoFechar: () => void }) {
  const [titulo, setTitulo] = useState('');
  const [texto, setTexto] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const enviar = async () => {
    if (titulo.trim().length < 3) { avisar('Dê um título para a ideia.', { erro: true }); return; }
    setOcupado(true);
    try { await rpc('enviar', { p_tipo: 'ideia', p_dados: { titulo, texto } }); invalidar('ideias', 'resumo'); avisar('Ideia enviada para a liderança.'); aoFechar(); } catch (e) { avisarErro(e); setOcupado(false); }
  };
  return (
    <Dialogo titulo="Nova ideia" aoFechar={aoFechar} pe={<Botao estilo="forte" ocupado={ocupado} onClick={enviar}>Enviar</Botao>}>
      <div className="formulario">
        <div className="campo"><label htmlFor="i-titulo">Qual é a ideia?</label><input id="i-titulo" value={titulo} maxLength={120} onChange={(e) => setTitulo(e.target.value)} /></div>
        <div className="campo"><label htmlFor="i-texto">Conte como funcionaria</label><textarea id="i-texto" rows={5} maxLength={3000} value={texto} onChange={(e) => setTexto(e.target.value)} /></div>
      </div>
    </Dialogo>
  );
}

/** Para quem envia ideias mas não decide: as próprias e as que a liderança publicou. */
export function Ideias() {
  const { perfil } = usarAcesso();
  const minhas = usarDados('ideias:minhas', () => listar('ideias', { filtro: (q) => q.eq('perfil_id', perfil.id), ordem: [['criado_em', false]] }));
  const publicas = usarDados('ideias:publicas', () => rpc<Linha[]>('ideias_publicas'));
  const [nova, setNova] = useState(false);
  const ideia = (i: Linha) => (
    <article key={i.id} className="ideia"><header><h3>{i.titulo}</h3><Marca tom={i.situacao === 'aprovada' || i.situacao === 'realizada' ? 'ouro' : undefined}>{SITUACAO_DA_IDEIA[i.situacao]}</Marca></header>
      {i.texto && <Texto>{i.texto}</Texto>}{i.resposta && <div className="resposta"><b>Resposta da liderança</b><Texto>{i.resposta}</Texto></div>}
      <p className="miudo">{i.nome && `${i.nome} · `}{dataPorExtenso(i.criado_em)}</p></article>
  );
  const outras = (publicas.dados ?? []).filter((i) => !minhas.dados?.some((m) => m.id === i.id));
  return (
    <>
      <Cabecalho titulo="Banco de ideias" texto="A liderança lê todas e responde por aqui."><Botao estilo="forte" onClick={() => setNova(true)}>Nova ideia</Botao></Cabecalho>
      {publicas.erro ? <Falha erro={publicas.erro} tentar={publicas.recarregar} /> : !publicas.dados || !minhas.dados ? <Carregando /> : (
        <>
          {minhas.dados.length > 0 && <section className="bloco-lista"><h2>As suas</h2><div className="ideias">{minhas.dados.map(ideia)}</div></section>}
          {outras.length > 0 && <section className="bloco-lista"><h2>Da mocidade</h2><div className="ideias">{outras.map(ideia)}</div></section>}
          {!minhas.dados.length && !outras.length && <Vazio titulo="A primeira pode ser a sua"><p>Um evento, um projeto, uma forma de servir. Escreva, mesmo que ainda esteja no começo.</p></Vazio>}
        </>
      )}
      {nova && <NovaIdeia aoFechar={() => setNova(false)} />}
    </>
  );
}

export const resumir = (t: string, n = 140) => textoPuro(t, n);
