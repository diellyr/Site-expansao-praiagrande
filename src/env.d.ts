/// <reference types="astro/client" />

declare namespace App {
  interface Locals {
    /** Conteúdo publicado do site, lido uma vez por requisição. */
    site(): Promise<import('./servicos/site').Site>;
    /** Verdadeiro quando quem navega está com o painel aberto (vê as mudanças na hora). */
    editando: boolean;
  }
}
