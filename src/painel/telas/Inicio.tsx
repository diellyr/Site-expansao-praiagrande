import { contagem, diaDaSemana, hora, local } from '../../dominio/datas';
import { formatarVersiculo } from '../../dominio/texto';
import { usarAcesso } from '../acesso';
import { listar, rpc, usarDados, usarTabela } from '../dados';
import { Elo } from '../rota';
import { Cabecalho, Icone } from '../ui';
import { BlocoData } from './Lista';
import { CartaoAviso, MinhaEscala, usarAvisos, usarMinhasEscalas } from './Mocidade';

export interface Resumo { mensagens: number; testemunhos: number; ideias: number; contas: number; solicitacoes: number; escalas: number }
export const usarResumo = () => usarDados('resumo', () => rpc<Resumo>('resumo_do_painel')).dados;

const conta = (n: number, um: string, varios: string) => (n === 1 ? um : varios.replace('#', String(n)));

export function Inicio() {
  const a = usarAcesso();
  const resumo = usarResumo();
  const versiculos = usarTabela('versiculos');
  const departamentos = usarTabela('departamentos');
  const avisos = usarAvisos().dados;
  const minhas = usarMinhasEscalas().dados ?? [];
  const eventos = usarDados(a.nivel('eventos') ? 'eventos:proximos' : null, () => listar('eventos', { filtro: (q) => q.eq('publicado', true).gt('inicio', new Date(Date.now() - 6 * 3_600_000).toISOString()), ordem: [['inicio', true]], limite: 4 })).dados;
  const igrejas = usarTabela(a.nivel('eventos') ? 'congregacoes' : null);

  const ativos = (versiculos ?? []).filter((v) => v.ativo);
  const hoje = local(new Date());
  const versiculo = ativos[Math.floor(Date.UTC(hoje.ano, hoje.mes - 1, hoje.dia) / 86_400_000) % (ativos.length || 1)];

  const atencao = resumo ? [
    resumo.contas > 0 && a.admin && { texto: conta(resumo.contas, 'Uma conta nova espera a sua aprovação', '# contas novas esperam a sua aprovação'), para: 'usuarios/pedidos' },
    resumo.solicitacoes > 0 && a.admin && { texto: conta(resumo.solicitacoes, 'Uma pessoa esqueceu a senha', '# pessoas esqueceram a senha'), para: 'usuarios/pedidos' },
    resumo.mensagens > 0 && { texto: conta(resumo.mensagens, 'Uma mensagem para ler', '# mensagens para ler'), para: 'mensagens' },
    resumo.testemunhos > 0 && { texto: conta(resumo.testemunhos, 'Um testemunho espera a sua avaliação', '# testemunhos esperam avaliação'), para: 'testemunhos' },
    resumo.ideias > 0 && { texto: conta(resumo.ideias, 'Uma ideia nova', '# ideias novas'), para: 'ideias' },
  ].filter((x) => x !== false) : [];

  const atalhos = [
    a.nivel('eventos') === 2 && { nome: 'Criar evento', para: 'eventos/novo' },
    a.nivel('galeria') === 2 && { nome: 'Enviar fotos', para: 'galeria' },
    a.nivel('avisos') === 2 && { nome: 'Escrever aviso', para: 'avisos/novo' },
    a.nivel('escalas') === 2 && { nome: 'Montar escala', para: 'escalas/novo' },
    a.nivel('paginas') === 2 && { nome: 'Editar as páginas', para: 'paginas' },
    a.admin && { nome: 'Dar acesso a alguém', para: 'usuarios/novo' },
    a.nivel('observabilidade') > 0 && { nome: 'Ver as visitas ao site', para: 'observabilidade' },
    ...a.departamentos.filter((d) => a.nivel('departamentos') === 1 && a.cuidaDe(d.id)).map((d) => ({ nome: `Cuidar da página ${d.nome}`, para: `departamentos/${d.id}` })),
    a.nivel('escalas') === 1 && { nome: 'Ver as escalas', para: 'escalas' },
    a.nivel('materiais') === 1 && { nome: 'Baixar materiais', para: 'materiais' },
    a.nivel('grupos') === 1 && { nome: 'Entrar nos grupos', para: 'grupos' },
    a.nivel('ideias') === 1 && { nome: 'Enviar uma ideia', para: 'ideias' },
  ].filter((x) => x !== false);

  return (
    <div className="inicio">
      <section className="saudacao ouro">
        <Cabecalho titulo={`A paz do Senhor, ${a.primeiroNome}.`} />
        {versiculo && <figure><blockquote className={versiculo.palavras_de_jesus ? 'escritura de-jesus' : 'escritura'}><p dangerouslySetInnerHTML={{ __html: formatarVersiculo(versiculo.texto) }} /></blockquote><figcaption className="referencia">{versiculo.referencia}</figcaption></figure>}
      </section>

      {atencao.length > 0 && <ul className="atencao">{atencao.map((x) => <li key={x.texto}><Elo para={x.para}><span>{x.texto}</span><Icone nome="seguir" /></Elo></li>)}</ul>}

      {minhas.length > 0 && <section className="bloco-lista"><h2>{minhas.length === 1 ? 'A sua escala' : 'As suas escalas'}</h2>{minhas.map((i) => <MinhaEscala key={i.id} item={i} />)}</section>}

      <div className="inicio-colunas">
        {a.nivel('eventos') > 0 && (
          <section className="bloco-lista">
            <h2>Próximos eventos</h2>
            {eventos && !eventos.length && <p className="miudo">Nada marcado por enquanto.</p>}
            <ul className="linhas simples">
              {(eventos ?? []).map((e) => {
                const dentro = <><BlocoData quando={e.inicio} /><span className="linha-texto"><b>{e.titulo}</b><small>{diaDaSemana(e.inicio)}, {hora(e.inicio)}{[', ', e.online ? 'on-line' : e.local_nome || igrejas?.find((c) => c.id === e.congregacao_id)?.nome || e.cidade].join('')}</small></span><span className="linha-marcas"><small>{e.cancelado ? 'cancelado' : contagem(e.inicio)}</small></span></>;
                return <li key={e.id}>{a.nivel('eventos') === 2 ? <Elo className="linha" para={`eventos/${e.id}`}>{dentro}</Elo> : <a className="linha" href={`/eventos/${e.slug}`} target="_blank" rel="noopener">{dentro}</a>}</li>;
              })}
            </ul>
          </section>
        )}
        <section className="bloco-lista atalhos">
          <h2>{a.nivel('eventos') === 2 || a.admin ? 'Fazer agora' : 'Para você'}</h2>
          <ul>{atalhos.map((x) => <li key={x.para}><Elo para={x.para}><Icone nome="seguir" /><span>{x.nome}</span></Elo></li>)}<li><a href="/" target="_blank" rel="noopener"><Icone nome="abrir" /><span>Abrir o site</span></a></li></ul>
        </section>
      </div>

      {a.nivel('avisos') > 0 && avisos && avisos.length > 0 && (
        <section className="bloco-lista"><h2>Avisos</h2><div className="avisos">{avisos.slice(0, 4).map((x) => <CartaoAviso key={x.id} aviso={x} departamento={departamentos?.find((d) => d.id === x.departamento_id)?.nome} />)}</div>{avisos.length > 4 && <Elo className="siga" para="avisos"><span>Ver todos os avisos</span><Icone nome="seguir" /></Elo>}</section>
      )}
    </div>
  );
}
