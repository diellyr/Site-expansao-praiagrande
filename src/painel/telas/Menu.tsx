import { useState } from 'react';
import { usarAcesso } from '../acesso';
import { alterar, criar, excluir, ordenar, usarTabela, type Linha } from '../dados';
import { Campos } from '../formulario/Campos';
import { validar, type Campo, type Valores } from '../formulario/tipos';
import { avisar, avisarErro, Botao, BotaoIcone, Cabecalho, Carregando, confirmar, Dialogo, Marca, Ordenavel, usarOrdem } from '../ui';

const CAMPOS: Campo[] = [
  { nome: 'rotulo', rotulo: 'Nome no menu', tipo: 'texto', max: 40, obrigatorio: true },
  { nome: 'url', rotulo: 'Para onde leva', tipo: 'link', obrigatorio: true, ajuda: 'Comece a escrever para escolher uma página do site, ou cole um link de fora.' },
  { nome: 'pai_id', rotulo: 'Fica dentro de', tipo: 'relacao', tabela: 'menu_itens', vazio: 'Nenhum: é um item principal', nomeDe: (l) => l.rotulo, filtro: (l, v) => !l.pai_id && l.id !== v.id, quando: (v) => !v.tem_filhos },
  { nome: 'visivel', rotulo: 'Aparece no menu', tipo: 'sim_nao' },
  { nome: 'nova_aba', rotulo: 'Abrir em outra aba', tipo: 'sim_nao', quando: (v) => /^https?:/i.test(v.url ?? '') },
];

function EditarItem({ inicio, total, aoFechar }: { inicio: Valores; total: number; aoFechar: () => void }) {
  const [v, setV] = useState(inicio);
  const [erros, setErros] = useState<Record<string, string>>({});
  const [ocupado, setOcupado] = useState(false);
  const salvar = async () => {
    const e = validar(CAMPOS, v);
    setErros(e);
    if (Object.keys(e).length) return;
    setOcupado(true);
    const dados = { rotulo: v.rotulo.trim(), url: v.url, pai_id: v.pai_id, visivel: v.visivel, nova_aba: v.nova_aba };
    try {
      await (v.id ? alterar('menu_itens', v.id, dados) : criar('menu_itens', { ...dados, ordem: total + 1 }));
      avisar('Menu atualizado.');
      aoFechar();
    } catch (erro) { avisarErro(erro); setOcupado(false); }
  };
  return (
    <Dialogo titulo={v.id ? 'Item do menu' : 'Novo item do menu'} aoFechar={aoFechar} pe={<Botao estilo="forte" ocupado={ocupado} onClick={salvar}>Salvar</Botao>}>
      <Campos campos={CAMPOS} valores={v} erros={erros} aoMudar={(n) => { setV(n); setErros({}); }} />
    </Dialogo>
  );
}

export function Menu() {
  const podeEditar = usarAcesso().nivel('menu') === 2;
  const itens = usarTabela('menu_itens');
  const [ordem, setOrdem] = usarOrdem(itens);
  const [editando, setEditando] = useState<Valores | null>(null);
  if (!itens) return <><Cabecalho titulo="Menu do site" /><Carregando /></>;

  const filhosDe = (id: string | null) => ordem.filter((i) => (i.pai_id ?? null) === id);
  const trocar = (id: string | null, novos: Linha[]) => { const fila = [...novos]; setOrdem(ordem.map((i) => ((i.pai_id ?? null) === id ? fila.shift()! : i))); };
  const soltar = (novos: Linha[]) => ordenar('menu_itens', novos.map((i) => i.id)).catch(avisarErro);
  const novo = (pai_id: string | null) => setEditando({ rotulo: '', url: '', pai_id, visivel: true, nova_aba: false });
  const apagar = async (i: Linha) => {
    const n = filhosDe(i.id).length;
    if (!(await confirmar({ titulo: 'Tirar do menu?', texto: `“${i.rotulo}” sai do menu${n ? ` junto com os ${n} itens de dentro` : ''}. A página continua existindo.`, sim: 'Tirar', perigo: true }))) return;
    try { await excluir('menu_itens', i.id); avisar('Item fora do menu.'); } catch (e) { avisarErro(e); }
  };
  const linha = (i: Linha) => (
    <div className="linha-menu">
      <button type="button" className="linha" disabled={!podeEditar} onClick={() => setEditando({ ...i, tem_filhos: filhosDe(i.id).length > 0 })}><span className="linha-texto"><b>{i.rotulo}</b><small>{i.url}</small></span>{!i.visivel && <Marca tom="preto">Escondido</Marca>}</button>
      {podeEditar && !i.pai_id && <BotaoIcone icone="mais" rotulo={`Colocar um item dentro de ${i.rotulo}`} onClick={() => novo(i.id)} />}
      {podeEditar && <BotaoIcone icone="lixo" rotulo={`Tirar ${i.rotulo} do menu`} onClick={() => apagar(i)} />}
    </div>
  );
  return (
    <>
      <Cabecalho titulo="Menu do site" texto="Arraste para mudar a ordem. No computador, os quatro primeiros itens ficam na barra do site e os demais entram em “Mais”. Cada item pode ter outros dentro dele.">{podeEditar && <Botao estilo="forte" onClick={() => novo(null)}>Novo item</Botao>}</Cabecalho>
      <Ordenavel className="linhas arvore" itens={filhosDe(null)} aoMudar={(n) => trocar(null, n)} aoSoltar={soltar} nome={(i) => i.rotulo}>
        {(i) => (
          <div className="ramo">
            {linha(i)}
            {filhosDe(i.id).length > 0 && <Ordenavel className="linhas filhos" itens={filhosDe(i.id)} aoMudar={(n) => trocar(i.id, n)} aoSoltar={soltar} nome={(f) => f.rotulo}>{linha}</Ordenavel>}
          </div>
        )}
      </Ordenavel>
      {editando && <EditarItem key={editando.id ?? 'novo'} inicio={editando} total={filhosDe(editando.pai_id).length} aoFechar={() => setEditando(null)} />}
    </>
  );
}
