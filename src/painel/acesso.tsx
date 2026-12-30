import { createContext, useContext } from 'react';
import { FUNCOES_FIXAS, moduloDe, type Nivel, type Papel } from './catalogo';

export interface Perfil {
  id: string;
  nome: string;
  email: string;
  telefone: string;
  papel: Papel;
  status: 'pendente' | 'ativo' | 'bloqueado';
  integrante_id: string | null;
  congregacao_id: string | null;
  precisa_trocar_senha: boolean;
}
/** Departamento da função da pessoa ou em que a ficha dela está na equipe. `cuida`: pode editar a página. */
export interface MeuDepartamento { id: string; slug: string; nome: string; funcao: string; cuida: boolean }
export interface DadosDeAcesso { perfil: Perfil; niveis: Record<string, Nivel>; departamentos: MeuDepartamento[] }

/** O que a pessoa conectada pode ver e mudar. A tela usa isto para esconder botões; quem garante é o banco. */
export class Acesso {
  constructor(readonly dados: DadosDeAcesso, readonly recarregar: () => void, readonly sair: () => void) {}

  get perfil() { return this.dados.perfil; }
  get departamentos() { return this.dados.departamentos; }
  get admin() { return this.perfil.papel === 'admin'; }
  get funcao() { return FUNCOES_FIXAS[this.perfil.papel] ?? this.departamentos.find((d) => d.id === this.perfil.papel)?.nome ?? ''; }
  get primeiroNome() { return this.perfil.nome.trim().split(/\s+/)[0] || 'você'; }

  nivel(modulo: string): Nivel {
    if (this.admin) return 2;
    if (moduloDe(modulo)?.soAdmin) return 0;
    return this.dados.niveis[modulo] ?? 0;
  }

  cuidaDe(departamentoId: string): boolean {
    return this.nivel('departamentos') === 2 || (this.nivel('departamentos') === 1 && this.departamentos.some((d) => d.id === departamentoId && d.cuida));
  }

  /** Quem cuida de alguma parte do site vê as mudanças na hora e ganha o botão "Editar esta página". */
  get editaOSite(): boolean {
    return ['paginas', 'menu', 'eventos', 'congregacoes', 'departamentos', 'integrantes', 'aniversariantes', 'galeria', 'videos', 'versiculos', 'aprendizado'].some((m) => this.nivel(m) === 2)
      || this.departamentos.some((d) => this.cuidaDe(d.id));
  }
}

export const ContextoAcesso = createContext<Acesso | null>(null);
export function usarAcesso(): Acesso {
  const a = useContext(ContextoAcesso);
  if (!a) throw new Error('usarAcesso fora do painel');
  return a;
}
