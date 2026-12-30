/// <reference types="astro/client" />

/** Versão publicada, lida de version.md em astro.config.mjs. */
declare const __VERSAO__: string;

declare namespace App {
  interface Locals {
    /** Conteúdo publicado do site, lido uma vez por requisição. */
    site(): Promise<import('./servicos/site').Site>;
    /** Verdadeiro quando quem navega está com o painel aberto (vê as mudanças na hora). */
    editando: boolean;
    /** Quem edita o site pode ver a festa de aniversário antes do dia, em /?festa. */
    previaDaFesta: boolean;
  }
}
