import { SUPABASE_CHAVE, SUPABASE_URL } from '../config/supabase';

type Valor = string | number | boolean | null;

async function mandar(caminho: string, corpo: unknown): Promise<Response> {
  try {
    return await fetch(`${SUPABASE_URL}${caminho}`, {
      method: 'POST',
      headers: { apikey: SUPABASE_CHAVE, 'content-type': 'application/json' },
      body: JSON.stringify(corpo),
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    throw new Error('Não consegui enviar. Confira a sua internet e tente de novo.');
  }
}

/** Envia um formulário público. O banco valida tudo de novo e limita a quantidade de envios. */
export async function enviar(tipo: string, dados: Record<string, Valor>): Promise<void> {
  const resposta = await mandar('/rest/v1/rpc/enviar', { p_tipo: tipo, p_dados: dados });
  if (resposta.ok) {
    // Para a contagem de visitas: só o tipo do formulário, nunca o que foi escrito.
    document.dispatchEvent(new CustomEvent('obs:conversion', { detail: { target: tipo } }));
    return;
  }
  const erro = await resposta.json().catch(() => ({}));
  throw new Error(erro.code === 'P0001' && erro.message ? erro.message : 'Não consegui enviar agora. Tente de novo em alguns minutos.');
}

/** Cria a conta de quem preencheu. Ela nasce esperando a aprovação de um administrador. */
export async function criarConta(dados: Record<string, unknown>): Promise<void> {
  const resposta = await mandar('/functions/v1/usuarios', { acao: 'cadastrar', ...dados });
  if (resposta.ok) return;
  const { erro } = await resposta.json().catch(() => ({}));
  throw new Error(erro ?? 'Não consegui criar a conta agora. Tente de novo em alguns minutos.');
}

function ler(form: HTMLFormElement): Record<string, Valor> {
  const dados: Record<string, Valor> = {};
  for (const c of form.elements) {
    if (!(c instanceof HTMLInputElement || c instanceof HTMLTextAreaElement || c instanceof HTMLSelectElement) || !c.name) continue;
    if (c instanceof HTMLInputElement && c.type === 'checkbox') dados[c.name] = c.checked;
    else if (c instanceof HTMLInputElement && c.type === 'radio') { if (c.checked) dados[c.name] = c.value; }
    else dados[c.name] = c.value.trim();
  }
  return dados;
}

/**
 * Liga todos os formulários marcados com data-envio="tipo".
 * Escuta na fase de captura para chegar antes da transição entre páginas do Astro: ela trataria o
 * envio como navegação, recarregando a tela e deixando os dados da pessoa no endereço.
 */
export function ligarFormularios() {
  document.addEventListener('submit', async (e) => {
    const form = e.target as HTMLFormElement;
    const tipo = form.dataset?.envio;
    if (!tipo) return;
    e.preventDefault();
    const botao = form.querySelector<HTMLButtonElement>('[type="submit"]')!;
    const retorno = form.querySelector<HTMLElement>('.retorno')!;
    retorno.textContent = '';
    retorno.removeAttribute('data-estado');
    botao.disabled = true;
    try {
      await enviar(tipo, ler(form));
      const pronto = form.querySelector<HTMLElement>('[data-pronto]');
      if (pronto) {
        [...form.children].forEach((f) => { (f as HTMLElement).hidden = f !== pronto; });
        pronto.hidden = false;
        pronto.focus();
      } else {
        retorno.dataset.estado = 'ok';
        retorno.textContent = 'Recebido. Obrigado!';
        form.reset();
      }
    } catch (erro) {
      retorno.dataset.estado = 'erro';
      retorno.textContent = (erro as Error).message;
    } finally {
      botao.disabled = false;
    }
  }, { capture: true });
}
