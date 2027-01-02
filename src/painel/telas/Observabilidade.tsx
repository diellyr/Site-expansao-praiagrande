import { useEffect, useRef, useState } from 'react';
import { diaDaSemanaCurto, diasAte, hojeSimples, hora, local, MESES_CURTOS } from '../../dominio/datas';
import { usarAcesso } from '../acesso';
import { listar, rpc, usarDados, type Linha } from '../dados';
import { Barras, EmTabela, Linhas, MapaDaSemana, numero, Quadro, type Celula, type Item, type Ponto } from '../graficos';
import { Botao, Cabecalho, Carregando, Falha, Filtros, Vazio } from '../ui';

type Contagem = { k: string; n: number }[];
interface Numeros {
  visitors: number; new_visitors: number; sessions: number; pageviews: number; avg_duration_s: number | null; bounce_rate: number | null;
  cta_clicks: number; form_submits: number; conversion: number | null;
}
interface Acontecido { id: number; at: string; event: 'pageview' | 'click' | 'form_submit'; path: string; target: string | null; device: string }
interface Visitas {
  bucket: 'hour' | 'day'; since: string | null; full: boolean; prev_from: string; kpis: Numeros; prev: Numeros;
  timeline: { t: string; pageviews: number; visitors: number }[]; heatmap: Celula[]; recent: Acontecido[];
  pages: Contagem; home_sessions: number; sections: Contagem; clicks: Contagem; forms: Contagem; referrers: Contagem;
  devices: Contagem; browsers: Contagem; os: Contagem; screens: { k: number; n: number }[]; regions: Contagem; live: number; live_devices: Contagem;
}

// ---------------------------------------------------------------- nomes

const PAGINAS: Record<string, string> = {
  '/': 'Página inicial', '/eventos': 'Agenda', '/eventos/calendario': 'Calendário', '/eventos/realizados': 'Eventos realizados', '/aniversariantes': 'Aniversariantes', '/404': 'Endereço que não existe',
};
/** Partes da página inicial, na ordem em que aparecem. As que dependem do dia só entram quando alguém as viu. */
const PARTES: [chave: string, nome: string, asVezes?: true][] = [
  ['proximo', 'Próximo encontro'], ['aniversario', 'Aniversariantes', true], ['avisos', 'Avisos', true], ['palavra', 'Versículo'], ['quem-somos', 'Quem somos'], ['eventos', 'Agenda'],
  ['congregacoes', 'Congregações'], ['pessoas', 'Pessoas'], ['filme', 'Filme e música'], ['videos', 'Vídeos'], ['aprendizado', 'Aprendizado'], ['participe', 'Testemunhos e ideias'], ['fale', 'Contato'],
];
const TOQUES: Record<string, string> = {
  cta: 'Botão da capa', whatsapp: 'WhatsApp', instagram: 'Instagram', youtube: 'YouTube', mapa: 'Mapa ou Waze', calendario: 'Baixar o calendário', email: 'E-mail', telefone: 'Telefone', 'outro-site': 'Outros sites',
  filme: 'Assistir ao filme', musica: 'Ouvir a música', video: 'Assistir a um vídeo', foto: 'Ampliar uma foto', arquivo: 'Baixar um arquivo',
};
const FORMULARIOS: Record<string, string> = { presenca: 'Confirmação de presença', ideia: 'Ideia', testemunho: 'Testemunho', mensagem: 'Mensagem', pergunta: 'Pergunta sobre um estudo' };
const APARELHOS: Record<string, string> = { mobile: 'Celular', tablet: 'Tablet', desktop: 'Computador' };
const TELAS = ['Celular', 'Celular deitado', 'Tablet', 'Notebook', 'Monitor grande'];
const ORIGENS: [RegExp, string][] = [
  [/^direto$/, 'Direto ou WhatsApp'], [/whatsapp/, 'WhatsApp'], [/^(ig|instagram)(\.com)?$/, 'Instagram'], [/^(fb|facebook)(\.com)?$/, 'Facebook'], [/^(youtube\.com|youtu\.be)$/, 'YouTube'], [/^tiktok(\.com)?$/, 'TikTok'],
  [/^google\.|googlequicksearchbox/, 'Google'], [/^bing\./, 'Bing'], [/^(mail\.google\.com|com\.google\.android\.gm)$/, 'Gmail'],
];
const FUSOS: Record<string, string> = {
  Sao_Paulo: 'Sudeste, Sul, GO e DF', Bahia: 'Bahia', Fortaleza: 'CE, MA, PB, PI e RN', Recife: 'Pernambuco', Maceio: 'Alagoas e Sergipe', Belem: 'Amapá e leste do Pará', Santarem: 'Oeste do Pará', Araguaina: 'Tocantins',
  Manaus: 'Amazonas', Eirunepe: 'Oeste do Amazonas', Cuiaba: 'Mato Grosso', Campo_Grande: 'Mato Grosso do Sul', Porto_Velho: 'Rondônia', Boa_Vista: 'Roraima', Rio_Branco: 'Acre', Noronha: 'Fernando de Noronha',
};
/** Sites conhecidos pelo nome, os outros pelo endereço, e a palavra que alguém pôs no link com a primeira letra maiúscula. */
const nomeDaOrigem = (k: string) => ORIGENS.find(([teste]) => teste.test(k))?.[1] ?? (k.includes('.') ? k : k.charAt(0).toUpperCase() + k.slice(1));
const nomeDaRegiao = (k: string) => { const cidade = k.split('/').at(-1)!; return k ? FUSOS[cidade] ?? `Outro país (${cidade.replaceAll('_', ' ')})` : 'O aparelho não diz'; };

/** Troca os códigos por nomes e soma os que ficam com o mesmo nome. */
function nomear(lista: Contagem, nome: (k: string) => string): Item[] {
  const soma = new Map<string, number>();
  for (const { k, n } of lista) soma.set(nome(k), (soma.get(nome(k)) ?? 0) + n);
  return [...soma].map(([n, valor]) => ({ nome: n, valor })).sort((a, b) => b.valor - a.valor);
}

const emDia = (p: { dia: number; mes: number }) => `${p.dia} ${MESES_CURTOS[p.mes - 1]}`;

/** O título de cada página que nasce do conteúdo do site: eventos, estudos, departamentos, congregações e páginas livres. */
function usarNomeDaPagina(): (caminho: string) => string {
  const { dados } = usarDados('observabilidade-nomes', async () => {
    const titulos = async (tabela: string, comeco: string, campos: string, nome: (l: Linha) => string) => (await listar(tabela, { campos: `slug, ${campos}` })).map((l): [string, string] => [`${comeco}/${l.slug}`, nome(l)]);
    return new Map((await Promise.all([
      titulos('paginas', '', 'titulo', (l) => l.titulo),
      titulos('eventos', '/eventos', 'titulo, inicio', (l) => `${l.titulo}, ${emDia(local(l.inicio))}`),
      titulos('estudos', '/aprendizado', 'titulo', (l) => l.titulo),
      titulos('departamentos', '/departamentos', 'nome', (l) => l.nome),
      titulos('congregacoes', '/congregacoes', 'nome', (l) => l.nome),
    ])).flat());
  });
  return (caminho) => PAGINAS[caminho] ?? dados?.get(caminho) ?? caminho;
}

// ---------------------------------------------------------------- período

const PERIODOS = [{ chave: '24h', nome: '24 h', dias: 1 }, { chave: '7d', nome: '7 dias', dias: 7 }, { chave: '30d', nome: '30 dias', dias: 30 }, { chave: '90d', nome: '90 dias', dias: 90 }] as const;
type Periodo = (typeof PERIODOS)[number]['chave'];
const GUARDADO = 'obs-period';

async function buscar(periodo: Periodo): Promise<Visitas & { em: Date }> {
  const agora = new Date();
  const dias = PERIODOS.find((p) => p.chave === periodo)!.dias;
  // Sempre desde a virada de uma hora ou da meia-noite de Brasília, para nenhuma ponta do gráfico sair cortada.
  const de = dias === 1 ? (Math.floor(+agora / 3_600_000) - 23) * 3_600_000 : Date.parse(`${hojeSimples(agora)}T00:00-03:00`) - (dias - 1) * 86_400_000;
  return { ...(await rpc<Visitas>('analytics_summary', { p_from: new Date(de).toISOString(), p_to: agora.toISOString() })), em: agora };
}

// ---------------------------------------------------------------- tela

export function Observabilidade() {
  const [periodo, setPeriodo] = useState<Periodo>(() => PERIODOS.find((p) => p.chave === sessionStorage.getItem(GUARDADO))?.chave ?? '7d');
  const [tabela, setTabela] = useState(false);
  const { dados, erro, desatualizado, recarregar } = usarDados(`observabilidade:${periodo}`, () => buscar(periodo));
  const nomeDaPagina = usarNomeDaPagina();
  const { editaOSite } = usarAcesso();
  // Enquanto o novo período não chega, o anterior continua na tela, mais claro.
  const anterior = useRef(dados);
  if (dados) anterior.current = dados;
  const d = dados ?? anterior.current;

  useEffect(() => {
    const relogio = setInterval(() => { if (!document.hidden) recarregar(); }, 60_000);
    return () => clearInterval(relogio);
  }, [recarregar]);

  const cabecalho = <Cabecalho titulo="Observabilidade" texto="Quantas pessoas visitam o site, de onde vêm e o que procuram. Sem cookies e sem nada que diga quem é cada uma." />;
  if (d && !d.since) {
    return <>{cabecalho}<Vazio titulo="Nenhuma visita por enquanto"><p>A primeira aparece aqui segundos depois de alguém abrir o site.{editaOSite && ' As suas não contam, porque você cuida dele.'}</p><Botao onClick={recarregar}>Ver de novo</Botao></Vazio><ComoContamos /></>;
  }
  return (
    <>
      {cabecalho}
      <div className="ferramentas">
        <Filtros rotulo="Período" valor={periodo} aoMudar={(p) => { sessionStorage.setItem(GUARDADO, p); setPeriodo(p); }} opcoes={PERIODOS.map(({ chave, nome }) => ({ chave, nome }))} />
        <Botao aria-pressed={tabela} onClick={() => setTabela(!tabela)}>Ver em tabela</Botao>
        {d && <span className="miudo">{desatualizado ? 'Não consegui atualizar. Estes números são das' : 'Atualizado às'} {hora(d.em)}</span>}
      </div>
      {erro ? <Falha erro={erro} tentar={recarregar} /> : !d ? <Carregando /> : <EmTabela.Provider value={tabela}><Relatorio d={d} ocupado={!dados} nomeDaPagina={nomeDaPagina} /></EmTabela.Provider>}
    </>
  );
}

function Relatorio({ d, ocupado, nomeDaPagina }: { d: Visitas; ocupado: boolean; nomeDaPagina: (caminho: string) => string }) {
  const visitas = d.kpis.sessions;
  const porHora = d.bucket === 'hour';
  const pontos = d.timeline.map(({ t, pageviews, visitors }, i): Ponto => {
    const [ano, mes, dia, h] = t.split(/[-T:]/).map(Number);
    const semana = diaDaSemanaCurto(`${t}:00-03:00`);
    return { x: i, eixo: porHora ? `${h}h` : d.timeline.length <= 7 ? `${semana} ${dia}` : `${dia}/${mes}`, nome: porHora ? `${semana}, das ${h}h às ${h + 1}h` : `${semana}, ${emDia({ dia, mes })} de ${ano}`, valores: [pageviews, visitors] };
  });
  const vistas = new Map(d.sections.map(({ k, n }) => [k, n]));
  const visitasCom = { todo: visitas, unidade: 'visitas', doTodo: 'das visitas' };
  const toques = nomear(d.clicks, (k) => TOQUES[k] ?? k);
  return (
    <div className="numeros" aria-busy={ocupado}>
      {d.full && <p className="recado-fixo">A contagem está em pausa: chegaram mais de 50 mil registros em 24 horas, e isso é robô, não visita. Ela volta sozinha quando o movimento cair.</p>}
      <Indicadores d={d} />
      <div className="quadros">
        <Quadro largo titulo={porHora ? 'Hora a hora' : 'Dia a dia'}><Linhas rotulo="Páginas vistas e pessoas ao longo do tempo" pontos={pontos} series={['Páginas vistas', 'Pessoas']} /></Quadro>
        <Quadro titulo="Páginas mais vistas"><Barras rotulo="Páginas mais vistas" itens={nomear(d.pages, nomeDaPagina)} todo={d.kpis.pageviews} unidade="vezes" doTodo="das páginas vistas" /></Quadro>
        <div className="pilha">
          <Quadro titulo="De onde as pessoas vêm"><Barras rotulo="De onde as pessoas vêm" itens={nomear(d.referrers, nomeDaOrigem)} {...visitasCom} /></Quadro>
          <Quadro titulo="Região" texto="Pelo fuso horário do aparelho."><Barras rotulo="Região" itens={nomear(d.regions, nomeDaRegiao)} todo={d.kpis.visitors} unidade="pessoas" doTodo="das pessoas" /></Quadro>
        </div>
        <Quadro titulo="Até onde vão na página inicial" texto="De cada 100 visitas que abrem a página inicial, quantas chegam a cada parte.">
          <Barras parte rotulo="Até onde vão na página inicial" itens={d.home_sessions ? PARTES.filter(([k, , asVezes]) => !asVezes || vistas.has(k)).map(([k, nome]) => ({ nome, valor: vistas.get(k) ?? 0 })) : []} todo={d.home_sessions} unidade="visitas" doTodo="das que abrem a página inicial" />
        </Quadro>
        <div className="pilha">
          <Quadro titulo="O que mais tocam"><Barras rotulo="O que mais tocam" itens={toques} todo={toques.reduce((soma, t) => soma + t.valor, 0)} unidade="toques" doTodo="dos toques" /></Quadro>
          <Quadro titulo="Formulários enviados" texto={d.kpis.form_submits > 0 && `${d.kpis.conversion?.toLocaleString('pt-BR')}% das visitas enviaram algum.`}>
            <Barras rotulo="Formulários enviados" itens={nomear(d.forms, (k) => FORMULARIOS[k] ?? k)} todo={d.kpis.form_submits} unidade="envios" doTodo="dos envios" />
          </Quadro>
        </div>
        <Quadro largo titulo="Dias e horários"><MapaDaSemana celulas={d.heatmap} /></Quadro>
      </div>
      <div className="quadros quatro">
        <Quadro titulo="Aparelhos"><Barras rotulo="Aparelhos" itens={nomear(d.devices, (k) => APARELHOS[k] ?? k)} {...visitasCom} /></Quadro>
        <Quadro titulo="Navegadores"><Barras rotulo="Navegadores" itens={nomear(d.browsers, (k) => k)} {...visitasCom} /></Quadro>
        <Quadro titulo="Sistemas"><Barras rotulo="Sistemas" itens={nomear(d.os, (k) => k)} {...visitasCom} /></Quadro>
        <Quadro titulo="Tamanho da tela"><Barras rotulo="Tamanho da tela" itens={d.screens.map(({ k, n }) => ({ nome: TELAS[k], valor: n }))} {...visitasCom} /></Quadro>
      </div>
      <AcabouDeAcontecer itens={d.recent} nomeDaPagina={nomeDaPagina} />
      <ComoContamos />
    </div>
  );
}

// ---------------------------------------------------------------- números do alto

const duracao = (s: number) => (s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')} s`);
const emPorcento = (n: number) => `${Math.round(n)}%`;
const INDICADORES: { nome: string; campo: keyof Numeros; formatar?: (n: number) => string; menosEMelhor?: true }[] = [
  { nome: 'Pessoas', campo: 'visitors' }, { nome: 'Pessoas novas', campo: 'new_visitors' }, { nome: 'Visitas', campo: 'sessions' }, { nome: 'Páginas vistas', campo: 'pageviews' },
  { nome: 'Tempo por visita', campo: 'avg_duration_s', formatar: duracao }, { nome: 'Saíram logo', campo: 'bounce_rate', formatar: emPorcento, menosEMelhor: true },
  { nome: 'Toques na capa', campo: 'cta_clicks' }, { nome: 'Formulários enviados', campo: 'form_submits' },
];

function Indicadores({ d }: { d: Visitas }) {
  // Só compara quando a contagem já existia no período anterior inteiro.
  const compara = Date.parse(d.since!) <= Date.parse(d.prev_from);
  return (
    <>
      <dl className="indicadores">
        <div className="agora" data-vivo={d.live > 0 || undefined}><dt>No site agora</dt><dd>{numero(d.live)}</dd><dd>{d.live ? d.live_devices.map(({ k, n }) => `${n} no ${APARELHOS[k].toLowerCase()}`).join(', ') : 'Nos últimos cinco minutos'}</dd></div>
        {INDICADORES.map(({ nome, campo, formatar = numero, menosEMelhor }) => {
          const agora = d.kpis[campo];
          const antes = compara ? d.prev[campo] : null;
          return (
            <div key={campo}>
              <dt>{nome}</dt>
              <dd>{agora === null ? '–' : formatar(agora)}</dd>
              {antes !== null && <dd>{agora !== null && antes > 0 && <Variacao agora={agora} antes={antes} menosEMelhor={menosEMelhor} emPontos={formatar === emPorcento} />} <span>antes {formatar(antes)}</span></dd>}
            </div>
          );
        })}
      </dl>
      <p className="miudo nota">{compara ? 'Comparado com os mesmos dias e horários do período anterior.' : `A contagem começou em ${emDia(local(d.since!))}. Com um período anterior completo, cada número mostra também quanto era antes.`}</p>
    </>
  );
}

function Variacao({ agora, antes, menosEMelhor = false, emPontos }: { agora: number; antes: number; menosEMelhor?: boolean; emPontos: boolean }) {
  const subiu = agora > antes;
  const quanto = Math.abs(Math.round(emPontos ? agora - antes : (100 * (agora - antes)) / antes));
  if (!quanto) return null;
  return <span data-tom={subiu === menosEMelhor ? 'ruim' : 'bom'}><span aria-hidden="true">{subiu ? '▲' : '▼'}</span><span className="so-leitor">{subiu ? 'subiu' : 'caiu'}</span> {numero(quanto)}{!emPontos ? '%' : quanto === 1 ? ' ponto' : ' pontos'}</span>;
}

// ---------------------------------------------------------------- fim da tela

const PRIMEIROS = 8;

function AcabouDeAcontecer({ itens, nomeDaPagina }: { itens: Acontecido[]; nomeDaPagina: (caminho: string) => string }) {
  const [tudo, setTudo] = useState(false);
  if (!itens.length) return null;
  const contar = ({ event, path, target }: Acontecido): [string, string] => {
    if (event === 'pageview') return [nomeDaPagina(path), 'página aberta'];
    if (event === 'click') return [TOQUES[target!] ?? target!, `toque em ${nomeDaPagina(path)}`];
    return [FORMULARIOS[target!] ?? target!, 'formulário enviado'];
  };
  return (
    <section className="bloco-lista">
      <h2>O que acabou de acontecer</h2>
      <ul className="linhas simples acontecido">
        {itens.slice(0, tudo ? undefined : PRIMEIROS).map((i) => {
          const [oQue, detalhe] = contar(i);
          return <li key={i.id}><div className="linha"><time dateTime={i.at}>{diasAte(i.at) ? `${emDia(local(i.at))}, ` : ''}{hora(i.at)}</time><span className="linha-texto"><b>{oQue}</b><small>{detalhe}</small></span><small>{APARELHOS[i.device]}</small></div></li>;
        })}
      </ul>
      {!tudo && itens.length > PRIMEIROS && <p className="acoes"><Botao onClick={() => setTudo(true)}>Mostrar mais</Botao></p>}
    </section>
  );
}

const ComoContamos = () => (
  <section className="bloco-lista como">
    <h2>Como contamos</h2>
    <ul>
      <li><b>Pessoa</b> é um navegador. Quem abre no celular e no computador conta como duas.</li>
      <li><b>Visita</b> termina depois de 30 minutos sem a pessoa no site. O tempo só corre com o site à vista.</li>
      <li><b>Saiu logo</b> quem abriu uma página, não tocou em nada e ficou menos de 10 segundos.</li>
      <li><b>Ficam de fora</b> robôs, quem liga o “Não rastrear” do navegador, a página de entrada, o painel e quem cuida do site. Por isso, os números reais são um pouco maiores.</li>
      <li><b>O WhatsApp não diz de onde a pessoa veio.</b> Para medir um cartaz ou um link do grupo, acrescente <code>?utm_source=cartaz</code> no fim do endereço. A palavra depois do = é você quem escolhe.</li>
      <li><b>Não guardamos</b> nome, e-mail, IP nem o que foi escrito nos formulários. Tudo se apaga sozinho depois de 13 meses.</li>
    </ul>
  </section>
);
