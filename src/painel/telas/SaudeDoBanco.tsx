import { useState, type ReactNode } from 'react';
import { dataSimples, diasAte, hojeSimples, hora, local, MESES_CURTOS } from '../../dominio/datas';
import { NOME_DA_TABELA } from '../catalogo';
import { invalidar, rpc, usarDados } from '../dados';
import { Barras, EmTabela, Linhas, porcento, Quadro, type Ponto } from '../graficos';
import { tamanho } from '../midias';
import { avisar, avisarErro, Botao, BotaoIcone, Cabecalho, Carregando, Falha, Filtros, Icone, Marca } from '../ui';

interface Tabela { schema: string; name: string }
interface Crescimento { deltaBytes: number; compareDate: string }
interface Horario { hour: number; minute: number; active: boolean; lastRunStatus: string | null; lastRunAt: string | null }
interface Medicao {
  measurementDate: string; collectedAt: string; dbSizeBytes: number; tablesBytes: number; storageBytes: number; storageFiles: number;
  topTables: (Tabela & { total_bytes: number; row_estimate: number })[]; securityFindings: (Tabela & { openTo: 'anon' | 'authenticated' })[];
}
interface Relatorio {
  latest: Medicao | null; growth24h: Crescimento | null; growth7d: Crescimento | null; history: { date: string; dbSizeBytes: number }[];
  lastSuccess: string | null; lastAttempt: { startedAt: string; origin: string; status: string } | null;
  errors: { id: number; startedAt: string; origin: string; code: string | null; message: string }[]; schedules: Horario[]; exposedSchemasChecked: string[];
}

const MB = 1_048_576;
/** O que o plano gratuito do Supabase oferece. */
const LIMITE_DO_BANCO = 500 * MB;
const LIMITE_DOS_ARQUIVOS = 1024 * MB;

/** As tabelas que não têm tela própria no painel. As que não estiverem aqui são do próprio Supabase. */
const OUTRAS: Record<string, string> = {
  'public.auditoria': 'Histórico', 'public.evento_presencas': 'Presenças confirmadas', 'public.grupo_posts': 'Murais dos grupos', 'public.grupo_membros': 'Pessoas dos grupos',
  'private.analytics_events': 'Visitas: páginas e toques', 'private.analytics_sessions': 'Visitas ao site', 'private.papeis': 'Funções', 'private.tentativas': 'Limite de envios', 'private.controle': 'Controle interno',
  'db_health.measurements': 'Medições do banco', 'db_health.run_log': 'Registro das medições', 'cron.job': 'Agendador', 'cron.job_run_details': 'Registro do agendador',
  'auth.users': 'Contas de acesso', 'auth.refresh_tokens': 'Acessos abertos', 'auth.sessions': 'Aparelhos conectados',
  'auth.one_time_tokens': 'Códigos de acesso', 'auth.identities': 'Identidade das contas', 'auth.audit_log_entries': 'Registro de entradas', 'storage.objects': 'Lista de arquivos', 'supabase_migrations.schema_migrations': 'Versões do banco',
};
const nomeDaTabela = ({ schema, name }: Tabela) => OUTRAS[`${schema}.${name}`] ?? (schema === 'public' ? NOME_DA_TABELA[name] ?? name : `Do Supabase: ${schema}.${name}`);

const CHAVE = 'saude';
const emHoras = ({ hour, minute }: Horario) => `${hour}h${minute ? String(minute).padStart(2, '0') : ''}`;
const dia = (instante: string) => { const d = diasAte(instante); return d === 0 ? 'hoje' : d === -1 ? 'ontem' : dataSimples(hojeSimples(new Date(instante))); };
const quando = (instante: string) => `${dia(instante)}, às ${hora(instante)}`;

function proxima(horarios: Horario[]): string | null {
  const agora = local(new Date());
  const ordem = horarios.filter((h) => h.active).sort((a, b) => a.hour * 60 + a.minute - b.hour * 60 - b.minute);
  if (!ordem.length) return null;
  const hoje = ordem.find((h) => h.hour * 60 + h.minute > agora.hora * 60 + agora.minuto);
  return hoje ? `hoje, às ${emHoras(hoje)}` : `amanhã, às ${emHoras(ordem[0])}`;
}

export function SaudeDoBanco() {
  const { dados: r, erro, desatualizado, recarregar } = usarDados(CHAVE, () => rpc<Relatorio>('db_health_get_report'));
  const [medindo, setMedindo] = useState(false);
  const [tabela, setTabela] = useState(false);
  const medir = async () => {
    setMedindo(true);
    try {
      const { ok, alreadyRunning, errorMessage } = await rpc<{ ok: boolean; alreadyRunning?: boolean; errorMessage?: string }>('db_health_run_now');
      if (ok) avisar('Medição feita.');
      else if (alreadyRunning) avisar('Já há uma medição em andamento. Espere um instante.');
      else avisar(`A medição não deu certo. ${errorMessage ?? ''}`, { erro: true });
      recarregar();
    } catch (e) { avisarErro(e); }
    setMedindo(false);
  };
  const cabecalho = (
    <Cabecalho titulo="Saúde do banco" texto="Quanto espaço o site ocupa no Supabase, se está crescendo e se alguma tabela ficou aberta. O banco se mede sozinho todos os dias.">
      {r && <Botao aria-pressed={tabela} onClick={() => setTabela(!tabela)}>Ver em tabela</Botao>}
      {r && <Botao estilo="forte" ocupado={medindo} onClick={medir}>{medindo ? 'Medindo…' : 'Medir agora'}</Botao>}
    </Cabecalho>
  );
  if (erro) return <>{cabecalho}<Falha erro={erro} tentar={recarregar} /></>;
  if (!r) return <>{cabecalho}<Carregando /></>;
  const atrasada = r.latest && diasAte(`${r.latest.measurementDate}T12:00-03:00`) < -1;
  return (
    <EmTabela.Provider value={tabela}>
      {cabecalho}
      <div className="numeros">
        {desatualizado && <p className="recado-fixo">Não consegui falar com o banco agora. Estes são os últimos números que chegaram.</p>}
        {!r.latest && <p className="recado-fixo">A primeira medição ainda não foi feita. Toque em Medir agora.</p>}
        {atrasada && <p className="recado-fixo">A última medição que deu certo é de {dataSimples(r.latest!.measurementDate)}. A medição automática pode ter parado: toque em Medir agora e veja as falhas no fim da tela.</p>}
        {r.latest && <Medidas r={r} m={r.latest} />}
        <div className="quadros">
          {r.latest && <Tabelas m={r.latest} />}
          <div className="pilha">
            {r.latest && <AcessoAsTabelas m={r.latest} esquemas={r.exposedSchemasChecked} />}
            <Horarios r={r} />
            <Quadro titulo="Falhas">
              {r.errors.length ? <ul className="lista-simples">{r.errors.map((e) => <li key={e.id}><b>{quando(e.startedAt)}</b><small>{e.origin === 'manual' ? 'Pedida no painel' : 'Automática'}: {e.message}{e.code && ` (${e.code})`}</small></li>)}</ul> : <Certo>Nenhuma falha nos últimos 30 dias.</Certo>}
            </Quadro>
          </div>
        </div>
      </div>
    </EmTabela.Provider>
  );
}

const Certo = ({ children }: { children: ReactNode }) => <p className="certo"><Icone nome="certo" /><span>{children}</span></p>;

function Medidas({ r, m }: { r: Relatorio; m: Medicao }) {
  const [dias, setDias] = useState<'7' | '30'>('30');
  const desde = diasAte(`${m.measurementDate}T12:00-03:00`) - Number(dias);
  const historico = r.history.filter((h) => diasAte(`${h.date}T12:00-03:00`) > desde);
  const pontos = historico.map(({ date, dbSizeBytes }): Ponto => { const [, mes, d] = date.split('-').map(Number); return { x: diasAte(`${date}T12:00-03:00`), eixo: `${d} ${MESES_CURTOS[mes - 1]}`, nome: dataSimples(date), valores: [dbSizeBytes / MB] }; });
  return (
    <>
      <div className="quadros">
        <Medidor titulo="Banco de dados" usado={m.dbSizeBytes} limite={LIMITE_DO_BANCO} oferece="500 MB">
          <dl className="ficha"><Cresceu titulo="Em 24 horas" c={r.growth24h} /><Cresceu titulo="Em 7 dias" c={r.growth7d} /></dl>
        </Medidor>
        <Medidor titulo="Fotos e arquivos enviados" usado={m.storageBytes} limite={LIMITE_DOS_ARQUIVOS} oferece="1 GB">
          <dl className="ficha"><div><dt>Quantidade</dt><dd>{m.storageFiles === 1 ? '1 arquivo' : `${m.storageFiles} arquivos`}</dd></div><div><dt>Medido</dt><dd>{quando(m.collectedAt)}</dd></div></dl>
        </Medidor>
      </div>
      <p className="miudo nota">Os limites são os do plano gratuito do Supabase. Se um deles for ultrapassado, o Supabase avisa quem criou o projeto e dá um prazo antes de limitar o acesso. Nada é apagado.</p>
      <div className="quadros">
        <Quadro largo titulo="Tamanho do banco dia a dia">
          <Filtros rotulo="Período do gráfico" valor={dias} aoMudar={setDias} opcoes={[{ chave: '7', nome: '7 dias' }, { chave: '30', nome: '30 dias' }]} />
          <Linhas rotulo="Tamanho do banco dia a dia" pontos={pontos} series={['Tamanho']} formatar={(n) => `${n.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} MB`} />
          {r.history.length < 2 && <p className="miudo">Só entram medições de verdade. A linha se forma com as próximas, uma por dia.</p>}
        </Quadro>
      </div>
    </>
  );
}

const Tabelas = ({ m }: { m: Medicao }) => (
  <Quadro titulo="Maiores tabelas" texto={`As tabelas ocupam ${tamanho(m.tablesBytes)}. O resto é a estrutura do próprio banco.`}>
    <Barras rotulo="Maiores tabelas" itens={m.topTables.map((t) => ({ nome: nomeDaTabela(t), valor: t.total_bytes }))} todo={m.tablesBytes} unidade="de espaço" doTodo="de todas as tabelas" formatar={tamanho} />
  </Quadro>
);

const AcessoAsTabelas = ({ m: { securityFindings: abertas }, esquemas }: { m: Medicao; esquemas: string[] }) => (
  <Quadro titulo="Acesso às tabelas">
    {abertas.length ? (
      <>
        <p>{abertas.length === 1 ? 'Uma tabela está sem regra de acesso.' : `${abertas.length} tabelas estão sem regra de acesso.`} Peça a quem programa o site para ligar a proteção (RLS) no Supabase.</p>
        <ul className="lista-simples">{abertas.map((f) => <li key={`${f.schema}.${f.name}`}><b>{nomeDaTabela(f)}</b><small><code>{f.schema}.{f.name}</code></small><Marca tom="vermelho">{f.openTo === 'anon' ? 'Aberta para qualquer pessoa' : 'Aberta para quem tem conta'}</Marca></li>)}</ul>
      </>
    ) : <Certo>Nenhuma tabela aberta. Todas têm regra de acesso.</Certo>}
    <p className="miudo">Confere {esquemas.length === 1 ? 'o esquema' : 'os esquemas'} <code>{esquemas.join(', ')}</code>, a parte do banco que a internet alcança.</p>
  </Quadro>
);

function Medidor({ titulo, usado, limite, oferece, children }: { titulo: string; usado: number; limite: number; oferece: string; children: ReactNode }) {
  const parte = usado / limite;
  const [estado, tom] = parte >= 0.9 ? ['Quase cheio', 'vermelho' as const] : parte >= 0.7 ? ['Enchendo', 'preto' as const] : ['Com folga', undefined];
  const texto = `${porcento(usado, limite)} de ${oferece}`;
  return (
    <Quadro titulo={titulo}>
      <p className="medida"><b>{usado ? tamanho(usado) : '0 KB'}</b><Marca tom={tom}>{estado}</Marca></p>
      <div className="medidor" role="meter" aria-label={titulo} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, Math.round(100 * parte))} aria-valuetext={texto} data-cheio={parte >= 0.9 || undefined}>{usado > 0 && <i style={{ width: `${Math.min(100, 100 * parte)}%` }} />}</div>
      <p className="miudo">{texto}</p>
      {children}
    </Quadro>
  );
}

const Cresceu = ({ titulo, c }: { titulo: string; c: Crescimento | null }) => (
  <div><dt>{titulo}</dt><dd>{!c ? 'Aguardando histórico' : Math.abs(c.deltaBytes) < 1024 ? 'Sem mudança' : `${c.deltaBytes > 0 ? '+' : '−'}${tamanho(Math.abs(c.deltaBytes))}`}</dd></div>
);

function Horarios({ r }: { r: Relatorio }) {
  const [novo, setNovo] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const mudar = async (funcao: string, h: { hour: number; minute: number }, aviso: string) => {
    setOcupado(true);
    try { await rpc(funcao, { p_hour: h.hour, p_minute: h.minute }); avisar(aviso); invalidar(CHAVE); setNovo(''); } catch (e) { avisarErro(e); }
    setOcupado(false);
  };
  const incluir = () => {
    const [hour, minute] = novo.split(':').map(Number);
    if (r.schedules.some((h) => h.hour === hour && h.minute === minute)) return avisar('Este horário já está na lista.');
    return mudar('db_health_add_schedule', { hour, minute }, 'Horário incluído.');
  };
  const seguinte = proxima(r.schedules);
  return (
    <Quadro titulo="Medição automática" texto={`${seguinte ? `A próxima é ${seguinte}.` : 'Nenhum horário ligado.'}${r.lastSuccess ? ` A última que deu certo foi ${quando(r.lastSuccess)}.` : ''}`}>
      {r.lastAttempt?.status === 'error' && <p><Marca tom="vermelho">Falhou</Marca> A tentativa mais recente, {quando(r.lastAttempt.startedAt)}, não deu certo.</p>}
      <ul className="horarios">
        {r.schedules.map((h) => (
          <li key={emHoras(h)}><b>{emHoras(h)}</b><small>{h.lastRunAt ? `rodou ${quando(h.lastRunAt)}` : 'ainda não rodou'}</small>{r.schedules.length > 1 && <BotaoIcone icone="lixo" rotulo={`Tirar o horário das ${emHoras(h)}`} disabled={ocupado} onClick={() => mudar('db_health_remove_schedule', h, 'Horário retirado.')} />}</li>
        ))}
      </ul>
      <form className="novo-horario" onSubmit={(e) => { e.preventDefault(); incluir(); }}>
        <label className="campo"><span className="rotulo">Novo horário (Brasília)</span><input type="time" value={novo} onChange={(e) => setNovo(e.target.value)} required /></label>
        <Botao type="submit" ocupado={ocupado}>Incluir</Botao>
      </form>
    </Quadro>
  );
}
