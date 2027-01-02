import type {
  Album, Aniversariante, Aviso, Congregacao, Conteudo, Departamento, Evento, Integrante, ItemMenu, MembroEquipe, Midia, Pagina, Testemunho, Versiculo, Video,
} from '../dominio/tipos';
import { aniversarioEm, hojeSimples, local, MESES } from '../dominio/datas';
import { lerMovimento, type Movimento } from '../dominio/movimento';

export interface ItemArvore extends ItemMenu { filhos: ItemMenu[] }

export interface PessoaDaEquipe { id: string; nome: string; funcao: string; lider: boolean; foto?: Midia; slug?: string }

/** Um dia com aniversário. A data é AAAA-MM-DD. */
export interface DiaDeAniversario { data: string; hoje: boolean; pessoas: Aniversariante[] }

export interface GrupoDeMes { chave: string; ano: number; mes: number; nome: string; eventos: Evento[] }

const porId = <T extends { id: string }>(lista: T[]) => new Map(lista.map((x) => [x.id, x]));
const DURACAO_PADRAO = 3 * 3_600_000;

/** Regras de leitura do conteúdo: o que é próximo, quem é de qual equipe, qual foto usar. */
export class Site {
  private midias: Map<string, Midia>;
  private igrejas: Map<string, Congregacao>;
  private pessoas: Map<string, Integrante>;
  /** Como o site se mexe e mostra fotos e vídeos, escolhido no painel. */
  readonly movimento: Movimento;

  constructor(readonly dados: Conteudo) {
    this.movimento = lerMovimento(dados.config.movimento);
    this.midias = porId(dados.midias);
    this.igrejas = porId(dados.congregacoes);
    this.pessoas = porId(dados.integrantes);
  }

  get config() { return this.dados.config; }

  /** O mesmo site com outras escolhas de movimento, para a prévia do painel. */
  experimentar(movimento: unknown): Site {
    return new Site({ ...this.dados, config: { ...this.config, movimento } });
  }

  midia(id: string | null | undefined): Midia | undefined {
    return id ? this.midias.get(id) : undefined;
  }

  pagina(slug: string): Pagina | undefined {
    return this.dados.paginas.find((p) => p.slug === slug);
  }

  menu(): ItemArvore[] {
    const visiveis = this.dados.menu.filter((i) => i.visivel).sort((a, b) => a.ordem - b.ordem)
      // A página de eventos se chama "Agenda" nos menus. Quem der outro nome a ela no painel fica com o nome que deu.
      .map((i) => (i.url === '/eventos' && i.rotulo === 'Eventos' ? { ...i, rotulo: 'Agenda' } : i));
    return visiveis.filter((i) => !i.pai_id).map((i) => ({ ...i, filhos: visiveis.filter((f) => f.pai_id === i.id) }));
  }

  // Eventos

  fimDe(e: Evento): number {
    return e.fim ? Date.parse(e.fim) : Date.parse(e.inicio) + DURACAO_PADRAO;
  }

  proximos(agora = Date.now()): Evento[] {
    return this.dados.eventos.filter((e) => this.fimDe(e) >= agora).sort((a, b) => a.inicio.localeCompare(b.inicio));
  }

  /** O próximo encontro para mostrar em destaque. Continua aqui enquanto acontece; cancelado não entra. */
  proximo(agora = Date.now()): Evento | undefined {
    return this.proximos(agora).find((e) => !e.cancelado);
  }

  realizados(agora = Date.now()): Evento[] {
    return this.dados.eventos.filter((e) => this.fimDe(e) < agora && !e.cancelado).sort((a, b) => b.inicio.localeCompare(a.inicio));
  }

  evento(slug: string): Evento | undefined {
    return this.dados.eventos.find((e) => e.slug === slug);
  }

  porMes(eventos: Evento[]): GrupoDeMes[] {
    const grupos = new Map<string, GrupoDeMes>();
    for (const e of eventos) {
      const d = local(e.inicio);
      const chave = `${d.ano}-${String(d.mes).padStart(2, '0')}`;
      const g = grupos.get(chave) ?? { chave, ano: d.ano, mes: d.mes, nome: MESES[d.mes - 1], eventos: [] };
      g.eventos.push(e);
      grupos.set(chave, g);
    }
    return [...grupos.values()];
  }

  /** Nome curto do lugar, endereço completo e coordenadas, venham do evento ou da congregação. */
  lugar(e: Evento) {
    const c = this.congregacao(e.congregacao_id);
    const nome = e.local_nome || (c ? `Congregação ${c.nome}` : '');
    const endereco = e.endereco || (c ? c.endereco : '');
    const cidade = e.cidade || c?.cidade || '';
    const completo = [endereco, c && !e.endereco ? c.bairro : '', cidade].filter(Boolean).join(', ');
    return { nome, endereco, cidade, completo, lat: e.lat ?? c?.lat ?? null, lng: e.lng ?? c?.lng ?? null, congregacao: c };
  }

  /** "Curva do S, Praia Grande". A cidade não se repete em nomes como "IPDA Santos". Sem nada cadastrado, avisa que o local ainda vai ser confirmado. */
  lugarCurto(e: Evento): string {
    const l = this.lugar(e);
    if (e.online) return ['On-line', l.nome].filter(Boolean).join(', ');
    const nome = l.congregacao && !e.local_nome ? l.congregacao.nome : l.nome;
    const cidade = nome.toLowerCase().endsWith(l.cidade.toLowerCase()) ? '' : l.cidade;
    return [nome, cidade].filter(Boolean).join(', ') || 'Local a confirmar';
  }

  /**
   * O título sem o nome do lugar no fim, para quando o lugar aparece logo ao lado:
   * "Culto Expansão Curva do S" vira ["Culto Expansão", " Curva do S"].
   */
  tituloSemLugar(e: Evento): [string, string] {
    const c = this.congregacao(e.congregacao_id);
    const titulo = e.titulo.trim();
    if (!c || e.local_nome || !titulo.toLowerCase().endsWith(` ${c.nome.toLowerCase()}`)) return [titulo, ''];
    const curto = titulo.slice(0, -c.nome.length).replace(/[\s,:–—-]+(?:(?:em|na|no|da|do|de)\s+)?$/i, '');
    return curto.length < 4 ? [titulo, ''] : [curto, titulo.slice(curto.length)];
  }

  // Pessoas e lugares

  congregacao(id: string | null | undefined): Congregacao | undefined {
    return id ? this.igrejas.get(id) : undefined;
  }

  congregacoes(): Congregacao[] {
    return [...this.dados.congregacoes].sort((a, b) => a.ordem - b.ordem);
  }

  departamentos(): Departamento[] {
    return [...this.dados.departamentos].sort((a, b) => a.ordem - b.ordem);
  }

  equipe(departamentoId: string): PessoaDaEquipe[] {
    return this.dados.equipe
      .filter((m) => m.departamento_id === departamentoId)
      .sort((a, b) => a.ordem - b.ordem)
      .map((m: MembroEquipe) => {
        const p = m.integrante_id ? this.pessoas.get(m.integrante_id) : undefined;
        return {
          id: m.id,
          nome: m.nome || p?.nome || '',
          funcao: m.funcao,
          lider: m.lider,
          foto: this.midia(m.foto_id ?? p?.foto_id),
          slug: p?.slug,
        };
      });
  }

  /** As fotos da fileira do início, sem repetir ninguém: quem serve nos departamentos, líderes primeiro, e, se for a escolha, os outros integrantes. */
  rostos(): Midia[] {
    const equipes = this.departamentos().flatMap((d) => this.equipe(d.id));
    const servem = new Set(equipes.map((p) => p.slug));
    const outros = this.movimento.rostos.quem === 'todos' ? this.integrantes().filter((i) => !servem.has(i.slug)) : [];
    const fotos = [...[...equipes.filter((p) => p.lider), ...equipes].map((p) => p.foto), ...outros.map((i) => this.midia(i.foto_id))];
    return [...new Set(fotos.filter((f) => f !== undefined))];
  }

  departamentosDe(integranteId: string): Departamento[] {
    const ids = new Set(this.dados.equipe.filter((m) => m.integrante_id === integranteId).map((m) => m.departamento_id));
    return this.departamentos().filter((d) => ids.has(d.id));
  }

  integrantes(): Integrante[] {
    return [...this.dados.integrantes].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR') || a.ordem - b.ordem);
  }

  // Aniversariantes

  /** Quem faz aniversário no mês (1 a 12), na ordem dos dias. */
  aniversariantesDoMes(mes: number): Aniversariante[] {
    return (this.dados.aniversariantes ?? []).filter((a) => a.mes === mes).sort((a, b) => a.dia - b.dia || a.nome.localeCompare(b.nome, 'pt-BR'));
  }

  /** Quem faz aniversário hoje. Sem ninguém hoje, o próximo dia que tem alguém. */
  proximoAniversario(agora = new Date()): DiaDeAniversario | undefined {
    const hoje = hojeSimples(agora);
    const ano = Number(hoje.slice(0, 4));
    const dias = new Map<string, Aniversariante[]>();
    for (const a of this.dados.aniversariantes ?? []) {
      const neste = aniversarioEm(ano, a.mes, a.dia);
      const data = neste >= hoje ? neste : aniversarioEm(ano + 1, a.mes, a.dia);
      dias.set(data, [...(dias.get(data) ?? []), a]);
    }
    const [data] = [...dias.keys()].sort();
    return data ? { data, hoje: data === hoje, pessoas: dias.get(data)!.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')) } : undefined;
  }

  congregacaoDe(a: Aniversariante): string {
    return this.congregacao(a.congregacao_id)?.nome ?? a.outra_congregacao;
  }

  // Mídia e Palavra

  albuns(): Album[] {
    return [...this.dados.albuns].sort((a, b) => a.ordem - b.ordem);
  }

  videos(categoria: Video['categoria'], departamentoId?: string): Video[] {
    return this.dados.videos
      .filter((v) => v.categoria === categoria && (!departamentoId || v.departamento_id === departamentoId))
      .sort((a, b) => a.ordem - b.ordem);
  }

  testemunhos(): Testemunho[] {
    return [...this.dados.testemunhos].sort((a, b) => (b.publicado_em ?? '').localeCompare(a.publicado_em ?? ''));
  }

  /** Avisos abertos a todos, os fixados primeiro. */
  avisos(agora = Date.now()): Aviso[] {
    return this.dados.avisos
      .filter((a) => !a.expira_em || Date.parse(a.expira_em) > agora)
      .sort((a, b) => Number(b.fixado) - Number(a.fixado) || b.criado_em.localeCompare(a.criado_em));
  }

  versiculos(): Versiculo[] {
    return this.dados.versiculos.filter((v) => v.ativo).sort((a, b) => a.ordem - b.ordem);
  }

  /** O mesmo versículo para todo mundo durante o dia inteiro. */
  versiculoDoDia(agora = new Date()): Versiculo | undefined {
    const lista = this.versiculos();
    if (!lista.length) return undefined;
    const d = local(agora);
    return lista[Math.floor(Date.UTC(d.ano, d.mes - 1, d.dia) / 86_400_000) % lista.length];
  }
}
