import { useMemo } from 'react';
import type { Midia } from '../dominio/tipos';
import { focoMidia, urlMidia } from '../dominio/midia';
import { criarSlug } from '../dominio/texto';
import { banco } from './cliente';
import { criar, ErroDeDados, listar, traduzirErro, usarDados } from './dados';
import { Seta } from './ui';

export interface MidiaDoPainel extends Midia { titulo: string; bytes: number; criado_em: string; atualizado_em: string }

/** Todas as mídias, com busca rápida pelo id. */
export function usarMidias() {
  const { dados, erro, carregando } = usarDados('midias', () => listar<MidiaDoPainel>('midias', { ordem: [['criado_em', false], ['caminho', true]] }));
  const mapa = useMemo(() => new Map((dados ?? []).map((m) => [m.id, m])), [dados]);
  return { lista: dados ?? [], mapa, erro, carregando };
}

export function Miniatura({ id, letra, largura = 320, className = '' }: { id?: string | null; letra?: string; largura?: number; className?: string }) {
  const { mapa } = usarMidias();
  const m = id ? mapa.get(id) : undefined;
  if (m && m.tipo === 'imagem') return <img className={`mini ${className}`} src={urlMidia(m, largura)} alt="" loading="lazy" style={{ objectPosition: focoMidia(m), backgroundColor: m.cor }} />;
  return <span className={`mini sem ${className}`} aria-hidden="true">{letra ? letra.trim().charAt(0).toUpperCase() : <Seta />}</span>;
}

// ---------------------------------------------------------------- envio de arquivos

const LARGURAS = [480, 960, 1600];
const LIMITE = 50 * 1024 * 1024;
const UM_ANO = '31536000';

const OUTROS: Record<string, { tipo: Midia['tipo']; ext: string }> = {
  'audio/mpeg': { tipo: 'audio', ext: 'mp3' },
  'audio/mp4': { tipo: 'audio', ext: 'm4a' },
  'audio/x-m4a': { tipo: 'audio', ext: 'm4a' },
  'audio/ogg': { tipo: 'audio', ext: 'ogg' },
  'video/mp4': { tipo: 'video', ext: 'mp4' },
  'video/webm': { tipo: 'video', ext: 'webm' },
  'application/pdf': { tipo: 'arquivo', ext: 'pdf' },
  'image/gif': { tipo: 'imagem', ext: 'gif' },
};

export const ACEITA_IMAGEM = 'image/jpeg,image/png,image/webp,image/avif,image/heic,image/heif,image/gif';
export const ACEITA_TUDO = `${ACEITA_IMAGEM},audio/mpeg,audio/mp4,audio/x-m4a,audio/ogg,video/mp4,video/webm,application/pdf`;

async function impressaoDigital(arquivo: Blob): Promise<string> {
  const h = await crypto.subtle.digest('SHA-256', await arquivo.arrayBuffer());
  return [...new Uint8Array(h)].slice(0, 6).map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function decodificar(arquivo: File): Promise<ImageBitmap | HTMLImageElement> {
  try {
    return await createImageBitmap(arquivo, { imageOrientation: 'from-image' });
  } catch {
    const url = URL.createObjectURL(arquivo);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      return img;
    } catch {
      throw new ErroDeDados(/hei[cf]/i.test(arquivo.type + arquivo.name) ? 'Este navegador não abre fotos no formato HEIC do iPhone. Envie pelo próprio iPhone ou salve a foto como JPG.' : `Não consegui abrir "${arquivo.name}". Envie uma foto em JPG, PNG ou WebP.`);
    } finally {
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    }
  }
}

const paraBlob = (tela: HTMLCanvasElement, tipo: string, qualidade: number) => new Promise<Blob | null>((r) => tela.toBlob(r, tipo, qualidade));

function desenhar(origem: CanvasImageSource, w: number, h: number): HTMLCanvasElement {
  const tela = document.createElement('canvas');
  tela.width = w;
  tela.height = h;
  const c = tela.getContext('2d')!;
  c.imageSmoothingQuality = 'high';
  c.drawImage(origem, 0, 0, w, h);
  return tela;
}

function corMedia(tela: HTMLCanvasElement): { cor: string; transparente: boolean } {
  const pequena = desenhar(tela, 16, 16).getContext('2d')!.getImageData(0, 0, 16, 16).data;
  let soma = [0, 0, 0];
  let peso = 0;
  for (let i = 0; i < pequena.length; i += 4) {
    const a = pequena[i + 3] / 255;
    soma = soma.map((s, j) => s + pequena[i + j] * a);
    peso += a;
  }
  const hex = soma.map((s) => Math.round(peso ? s / peso : 217).toString(16).padStart(2, '0')).join('');
  return { cor: `#${hex}`, transparente: peso < 255 };
}

async function guardar(caminho: string, corpo: Blob) {
  const { error } = await banco.storage.from('midia').upload(caminho, corpo, { cacheControl: UM_ANO, contentType: corpo.type });
  // O nome do arquivo vem do conteúdo dele: se já existe, é o mesmo arquivo.
  if (error && !/exists|duplicate/i.test(error.message)) throw /row-level|policy|unauthorized/i.test(error.message) ? new ErroDeDados('O seu acesso não permite enviar arquivos.') : traduzirErro({ message: error.message });
}

/** Prepara o arquivo no próprio navegador (fotos viram versões leves para celular e computador), envia e registra na biblioteca. */
export async function enviarArquivo(arquivo: File): Promise<MidiaDoPainel> {
  if (arquivo.size > LIMITE) throw new ErroDeDados(`"${arquivo.name}" passa de 50 MB. ${arquivo.type.startsWith('video/') ? 'Para vídeos, use o YouTube.' : 'Envie uma versão menor.'}`);
  const imagem = (arquivo.type.startsWith('image/') || /\.(hei[cf])$/i.test(arquivo.name)) && arquivo.type !== 'image/gif' && arquivo.type !== 'image/svg+xml';
  const outro = OUTROS[arquivo.type];
  if (!imagem && !outro) throw new ErroDeDados(`O formato de "${arquivo.name}" não é aceito. Envie fotos, músicas em MP3, vídeos em MP4 ou PDF.`);

  const titulo = arquivo.name.replace(/\.[^.]+$/, '');
  const caminho = `uploads/${new Date().getFullYear()}/${criarSlug(titulo).slice(0, 40) || 'arquivo'}-${await impressaoDigital(arquivo)}`;
  const { data: existente } = await banco.from('midias').select('*').eq('origem', 'storage').eq('caminho', caminho).maybeSingle();
  if (existente) return existente as MidiaDoPainel;

  const registro: Record<string, unknown> = { caminho, origem: 'storage', titulo: titulo.slice(0, 160) };
  if (imagem) {
    const original = await decodificar(arquivo);
    const [w, h] = 'naturalWidth' in original ? [original.naturalWidth, original.naturalHeight] : [original.width, original.height];
    const maior = Math.min(w, LARGURAS[LARGURAS.length - 1]);
    const larguras = [...new Set([...LARGURAS.filter((l) => l < maior), maior])].sort((a, b) => a - b);
    const versoes: { largura: number; blob: Blob }[] = [];
    let ext = 'webp';
    let fonte: CanvasImageSource = original;
    let cor = '';
    for (const largura of [...larguras].reverse()) {
      const tela = desenhar(fonte, largura, Math.max(1, Math.round((h * largura) / w)));
      fonte = tela;
      if (!cor) {
        const media = corMedia(tela);
        cor = media.cor;
        const teste = await paraBlob(tela, 'image/webp', 0.82);
        // Safari antigo não gera WebP: usa JPG, ou PNG quando a imagem tem fundo transparente.
        if (teste?.type !== 'image/webp') ext = media.transparente ? 'png' : 'jpg';
      }
      const blob = await paraBlob(tela, ext === 'jpg' ? 'image/jpeg' : `image/${ext}`, 0.82);
      if (!blob) throw new ErroDeDados(`Não consegui preparar "${arquivo.name}". Tente uma foto menor.`);
      versoes.push({ largura, blob });
    }
    if ('close' in original) original.close();
    await Promise.all(versoes.map((v) => guardar(`${caminho}-${v.largura}.${ext}`, v.blob)));
    Object.assign(registro, { tipo: 'imagem', ext, larguras, w: maior, h: Math.round((h * maior) / w), cor, bytes: versoes.reduce((n, v) => n + v.blob.size, 0) });
  } else {
    await guardar(`${caminho}.${outro.ext}`, arquivo);
    Object.assign(registro, { tipo: outro.tipo, ext: outro.ext, larguras: [], bytes: arquivo.size });
  }
  return (await criar('midias', registro))[0] as unknown as MidiaDoPainel;
}

/** Endereços de todos os arquivos de uma mídia guardada no Supabase. */
export function arquivosDaMidia(m: Midia): string[] {
  if (m.origem !== 'storage') return [];
  return m.larguras.length ? m.larguras.map((l) => `${m.caminho}-${l}.${m.ext}`) : [`${m.caminho}.${m.ext}`];
}

export const tamanho = (bytes: number) => (bytes >= 1_048_576 ? `${(bytes / 1_048_576).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);
