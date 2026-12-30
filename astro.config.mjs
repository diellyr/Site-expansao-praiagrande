import { readFileSync } from 'node:fs';
import { defineConfig } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';
import react from '@astrojs/react';

// O número que o painel mostra é o da primeira linha do histórico em version.md.
const versao = readFileSync(new URL('./version.md', import.meta.url), 'utf8').match(/^\| *(\d+\.\d+\.\d+) *\|/m)?.[1];
if (!versao) throw new Error('Não achei a versão em version.md. A primeira linha do histórico precisa ser assim: | 1.2.3 | 30/12/2026 | O que mudou |');

export default defineConfig({
  output: 'server',
  session: false,
  adapter: cloudflare({ imageService: 'passthrough' }),
  integrations: [react()],
  prefetch: { prefetchAll: false, defaultStrategy: 'hover' },
  devToolbar: { enabled: false },
  vite: { define: { __VERSAO__: JSON.stringify(versao) } },
});
