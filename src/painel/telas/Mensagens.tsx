import { useEffect, useState } from 'react';
import { dataPorExtenso, hora } from '../../dominio/datas';
import { textoPuro } from '../../dominio/texto';
import { usarAcesso } from '../acesso';
import { alterar, excluir, listar, usarDados, type Linha } from '../dados';
import { Elo, irPara } from '../rota';
import { avisar, avisarErro, Botao, Busca, Cabecalho, Carregando, combina, confirmar, copiar, Falha, Filtros, Icone, Marca, Vazio } from '../ui';

export const ASSUNTOS: Record<string, string> = { geral: 'Fale conosco', oracao: 'Pedido de oração', conselheiros: 'Conselheiros', participar: 'Quer participar', eventos: 'Eventos', site: 'Site', pergunta: 'Pergunta de estudo' };
const SITUACOES = [['nova', 'Novas'], ['lida', 'Lidas'], ['respondida', 'Respondidas'], ['arquivada', 'Arquivadas']] as const;

function soNumeros(t: string) { const n = t.replace(/\D/g, ''); return n.length === 10 || n.length === 11 ? `55${n}` : n; }

function Aberta({ m }: { m: Linha }) {
  const podeEditar = usarAcesso().nivel('mensagens') === 2;
  const [nota, setNota] = useState(m.anotacoes);
  useEffect(() => setNota(m.anotacoes), [m.id, m.anotacoes]);
  // Abrir já conta como leitura.
  useEffect(() => { if (podeEditar && m.situacao === 'nova') alterar('mensagens', m.id, { situacao: 'lida' }).catch(() => {}); }, [m.id]);
  const mudar = async (v: Record<string, unknown>, aviso: string) => { try { await alterar('mensagens', m.id, v); avisar(aviso); } catch (e) { avisarErro(e); } };
  const apagar = async () => {
    if (!(await confirmar({ titulo: 'Excluir esta mensagem?', texto: 'Ela é apagada de vez e não dá para recuperar.', sim: 'Excluir', perigo: true }))) return;
    try { await excluir('mensagens', m.id); avisar('Mensagem excluída.'); irPara('mensagens'); } catch (e) { avisarErro(e); }
  };
  const saudacao = `A paz do Senhor${m.nome ? `, ${m.nome.split(' ')[0]}` : ''}!\n\n`;
  const zap = soNumeros(m.telefone);
  return (
    <article className="mensagem">
      <header>
        <Elo para="mensagens" className="voltar"><Icone nome="voltar" />Todas</Elo>
        <h2>{m.nome || 'Sem nome'}</h2>
        <p className="miudo">{ASSUNTOS[m.assunto]}{m.origem && `, ${m.origem}`}. {dataPorExtenso(m.criado_em)}, {hora(m.criado_em)}</p>
      </header>
      <p className="mensagem-texto">{m.mensagem}</p>
      {(m.email || m.telefone) ? (
        <div className="acoes">
          {m.email && <a className="b b-linha" href={`mailto:${m.email}?subject=${encodeURIComponent('Expansão Praia Grande')}&body=${encodeURIComponent(saudacao)}`}><Icone nome="responder" /><span>Responder por e-mail</span></a>}
          {zap.length >= 12 && <a className="b b-linha" href={`https://wa.me/${zap}?text=${encodeURIComponent(saudacao)}`} target="_blank" rel="noopener"><Icone nome="responder" /><span>Responder no WhatsApp</span></a>}
          {m.email && <Botao estilo="texto" onClick={() => copiar(m.email, 'E-mail copiado.')}>{m.email}</Botao>}
          {m.telefone && <Botao estilo="texto" onClick={() => copiar(m.telefone, 'Telefone copiado.')}>{m.telefone}</Botao>}
        </div>
      ) : <p className="miudo">A pessoa preferiu não deixar contato.</p>}
      {podeEditar ? (
        <>
          <div className="campo"><label htmlFor="anotacoes">Anotações da liderança</label><textarea id="anotacoes" rows={3} value={nota} onChange={(e) => setNota(e.target.value)} onBlur={() => { if (nota !== m.anotacoes) mudar({ anotacoes: nota }, 'Anotação salva.'); }} placeholder="Quem atendeu, o que ficou combinado…" /></div>
          <div className="acoes">
            {m.situacao !== 'respondida' && <Botao icone="certo" onClick={() => mudar({ situacao: 'respondida' }, 'Marcada como respondida.')}>Já respondi</Botao>}
            {m.situacao !== 'arquivada' ? <Botao onClick={() => mudar({ situacao: 'arquivada' }, 'Mensagem arquivada.')}>Arquivar</Botao> : <Botao onClick={() => mudar({ situacao: 'lida' }, 'Mensagem de volta para as lidas.')}>Tirar do arquivo</Botao>}
            {m.situacao === 'lida' && <Botao estilo="texto" onClick={async () => { await mudar({ situacao: 'nova' }, 'Marcada como não lida.'); irPara('mensagens'); }}>Marcar como não lida</Botao>}
            <Botao estilo="perigo" icone="lixo" onClick={apagar}>Excluir</Botao>
          </div>
        </>
      ) : m.anotacoes && <div className="resposta"><b>Anotações da liderança</b><p>{m.anotacoes}</p></div>}
    </article>
  );
}

export function Mensagens({ id }: { id?: string }) {
  const { dados, erro, recarregar } = usarDados('mensagens', () => listar('mensagens', { ordem: [['criado_em', false]] }));
  const [situacao, setSituacao] = useState<string>('nova');
  const [assunto, setAssunto] = useState('');
  const [procura, setProcura] = useState('');
  const aberta = dados?.find((m) => m.id === id);
  // Se não há nada novo, começa mostrando as lidas.
  useEffect(() => { if (dados && situacao === 'nova' && !dados.some((m) => m.situacao === 'nova') && dados.length) setSituacao('lida'); }, [Boolean(dados)]);
  const vistas = (dados ?? []).filter((m) => (procura ? combina(`${m.nome} ${m.email} ${m.telefone} ${m.mensagem}`, procura) : m.situacao === situacao || m.id === id) && (!assunto || m.assunto === assunto));
  return (
    <>
      <Cabecalho titulo="Mensagens" texto="O que chega pelo formulário de contato, pelos pedidos de oração e pelas perguntas dos estudos. Trate cada uma com sigilo." />
      {erro ? <Falha erro={erro} tentar={recarregar} /> : !dados ? <Carregando /> : !dados.length ? <Vazio titulo="Nenhuma mensagem"><p>Quando alguém escrever pelo site, a mensagem aparece aqui.</p></Vazio> : (
        <div className="correio" data-aberta={aberta ? '' : undefined}>
          <div className="ferramentas">
            <Filtros rotulo="Situação" valor={procura ? '' : situacao} aoMudar={(v) => { setProcura(''); setSituacao(v); }} opcoes={SITUACOES.map(([chave, nome]) => ({ chave, nome, total: dados.filter((m) => m.situacao === chave).length }))} />
            <Busca valor={procura} aoMudar={setProcura} rotulo="Procurar" />
            <select aria-label="Assunto" value={assunto} onChange={(e) => setAssunto(e.target.value)}><option value="">Todos os assuntos</option>{Object.entries(ASSUNTOS).filter(([k]) => dados.some((m) => m.assunto === k)).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
          </div>
          <div className="correio-lista">
            {!vistas.length && <p className="miudo">Nada por aqui.</p>}
            <ul className="linhas">
              {vistas.map((m) => (
                <li key={m.id} data-ativo={m.id === id || undefined}><Elo className="linha" manter para={`mensagens/${m.id}`}><span className="linha-texto"><b data-nova={m.situacao === 'nova' || undefined}>{m.nome || 'Sem nome'}</b><small>{textoPuro(m.mensagem, 90)}</small></span><span className="linha-marcas"><Marca tom={m.assunto === 'oracao' ? 'ouro' : undefined}>{ASSUNTOS[m.assunto]}</Marca></span></Elo></li>
              ))}
            </ul>
          </div>
          {aberta ? <Aberta m={aberta} /> : <div className="correio-vazio"><p className="miudo">Escolha uma mensagem para ler.</p></div>}
        </div>
      )}
    </>
  );
}
