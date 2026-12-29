import { useState } from 'react';
import { usarAcesso } from '../acesso';
import { NOME_DO_PAPEL } from '../catalogo';
import { banco } from '../cliente';
import { alterar, traduzirErro, usarTabela } from '../dados';
import type { Grupo, Valores } from '../formulario/tipos';
import { avisar, avisarErro, Botao, Cabecalho } from '../ui';
import { BarraDeSalvar, Grupos } from './Edicao';

const CAMPOS: Grupo[] = [{
  titulo: 'Seus dados',
  campos: [
    { nome: 'nome', rotulo: 'Nome', tipo: 'texto', max: 120, obrigatorio: true }, { nome: 'telefone', rotulo: 'WhatsApp', tipo: 'texto', modo: 'tel', max: 30, largura: 'meia' },
    { nome: 'congregacao_id', rotulo: 'Congregação', tipo: 'relacao', tabela: 'congregacoes', vazio: 'Não informada', largura: 'meia' },
  ],
}];

/** Senha nova em dois campos, usada no perfil e no primeiro acesso. */
export function TrocarSenha({ aoTrocar, botao = 'Trocar a senha' }: { aoTrocar: () => void; botao?: string }) {
  const [senha, setSenha] = useState('');
  const [de_novo, setDeNovo] = useState('');
  const [ver, setVer] = useState(false);
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const enviar = async (e: { preventDefault(): void }) => {
    e.preventDefault();
    if (senha.length < 8 || !/[a-z]/i.test(senha) || !/\d/.test(senha)) { setErro('Use pelo menos 8 caracteres, com letras e números.'); return; }
    if (senha !== de_novo) { setErro('As duas senhas estão diferentes.'); return; }
    setErro('');
    setOcupado(true);
    const { error } = await banco.auth.updateUser({ password: senha });
    setOcupado(false);
    if (error) { setErro(traduzirErro({ code: error.code, message: error.message }).message); return; }
    setSenha('');
    setDeNovo('');
    aoTrocar();
  };
  const tipo = ver ? 'text' : 'password';
  return (
    <form className="formulario trocar-senha" onSubmit={enviar}>
      <div className="campo"><label htmlFor="s-nova">Senha nova</label><input id="s-nova" type={tipo} autoComplete="new-password" value={senha} maxLength={72} onChange={(e) => setSenha(e.target.value)} /><p className="ajuda">Pelo menos 8 caracteres, com letras e números.</p></div>
      <div className="campo"><label htmlFor="s-repete">Escreva de novo</label><input id="s-repete" type={tipo} autoComplete="new-password" value={de_novo} maxLength={72} onChange={(e) => setDeNovo(e.target.value)} /></div>
      <label className="chave"><input type="checkbox" role="switch" checked={ver} onChange={(e) => setVer(e.target.checked)} /><span>Mostrar a senha</span></label>
      {erro && <p className="erro-campo" role="alert">{erro}</p>}
      <div className="acoes"><Botao estilo="forte" type="submit" ocupado={ocupado}>{botao}</Botao></div>
    </form>
  );
}

export function Perfil() {
  const a = usarAcesso();
  const integrantes = usarTabela('integrantes', [['nome', true]]);
  const base: Valores = { nome: a.perfil.nome, telefone: a.perfil.telefone, congregacao_id: a.perfil.congregacao_id };
  const [v, setV] = useState(base);
  const [ocupado, setOcupado] = useState(false);
  const mudou = JSON.stringify(v) !== JSON.stringify(base);
  const salvar = async () => {
    if (!v.nome.trim()) { avisar('Escreva o seu nome.', { erro: true }); return; }
    setOcupado(true);
    try { await alterar('perfis', a.perfil.id, v); a.recarregar(); avisar('Dados salvos.'); } catch (e) { avisarErro(e); }
    setOcupado(false);
  };
  const ficha = integrantes?.find((i) => i.id === a.perfil.integrante_id);
  const todosOsAparelhos = async () => { const { error } = await banco.auth.signOut({ scope: 'others' }); if (error) avisarErro(traduzirErro({ message: error.message })); else avisar('Os outros aparelhos vão pedir a senha de novo.'); };
  return (
    <>
      <Cabecalho titulo="Seu perfil" texto={`${NOME_DO_PAPEL[a.perfil.papel]}. Você entra com ${a.perfil.email}.`}><Botao onClick={a.sair}>Sair do painel</Botao></Cabecalho>
      <Grupos grupos={CAMPOS} valores={v} aoMudar={setV} />
      <section className="grupo"><header><h2>Na mocidade</h2></header>
        <div className="campos">
          <p>{ficha ? <>Você aparece na lista de integrantes como <b>{ficha.nome}</b>.</> : 'O seu acesso ainda não está ligado à lista de integrantes. Um administrador pode ligar em Usuários.'}</p>
          {a.departamentos.length > 0 && <ul className="linhas simples">{a.departamentos.map((d) => <li key={`${d.id}${d.funcao}`}><div className="linha"><span className="linha-texto"><b>{d.nome}</b><small>{[d.funcao, d.lider && 'liderança'].filter(Boolean).join(', ')}</small></span></div></li>)}</ul>}
        </div>
      </section>
      <section className="grupo"><header><h2>Senha</h2><p>Use uma senha que você não usa em outro lugar.</p></header><div className="campos"><TrocarSenha aoTrocar={() => avisar('Senha trocada.')} /><Botao estilo="texto" onClick={todosOsAparelhos}>Sair dos outros aparelhos</Botao></div></section>
      {mudou && <BarraDeSalvar mudou ocupado={ocupado} salvar={salvar} descartar={() => setV(base)} />}
    </>
  );
}
