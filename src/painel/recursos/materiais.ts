import { criarSlug } from '../../dominio/texto';
import { banco } from '../cliente';
import { ErroDeDados, traduzirErro, type Linha } from '../dados';
import { avisar, avisarErro } from '../ui';

const LIMITE = 50 * 1024 * 1024;

/** Arquivos ficam em um lugar fechado: cada download usa um endereço que vale por dois minutos. */
export async function abrirMaterial(l: Linha) {
  if (!l.arquivo) { window.open(l.url, '_blank', 'noopener'); return; }
  const { data, error } = await banco.storage.from('materiais').createSignedUrl(l.arquivo, 120, { download: l.arquivo_nome || true });
  if (error) { avisar(/not.?found/i.test(error.message) ? 'Este arquivo não existe mais. Peça para a liderança enviar de novo.' : 'Não consegui baixar agora. Tente de novo.', { erro: true }); return; }
  location.assign(data.signedUrl);
}

export async function enviarMaterial(arquivo: File): Promise<{ arquivo: string; arquivo_nome: string; bytes: number }> {
  if (arquivo.size > LIMITE) throw new ErroDeDados(`"${arquivo.name}" passa de 50 MB. Suba para o Google Drive e cole o link.`);
  const ext = arquivo.name.match(/\.([a-z0-9]{1,8})$/i)?.[1].toLowerCase() ?? 'bin';
  const caminho = `${new Date().getFullYear()}/${crypto.randomUUID()}/${criarSlug(arquivo.name.replace(/\.[^.]+$/, '')).slice(0, 60) || 'arquivo'}.${ext}`;
  const { error } = await banco.storage.from('materiais').upload(caminho, arquivo, { contentType: arquivo.type || 'application/octet-stream' });
  if (error) throw /row-level|policy|unauthorized/i.test(error.message) ? new ErroDeDados('O seu acesso não permite enviar materiais.') : traduzirErro({ message: error.message });
  return { arquivo: caminho, arquivo_nome: arquivo.name.slice(0, 160), bytes: arquivo.size };
}

export async function apagarArquivo(caminho: string) {
  const { error } = await banco.storage.from('materiais').remove([caminho]);
  if (error) avisarErro(traduzirErro({ message: error.message }));
}
