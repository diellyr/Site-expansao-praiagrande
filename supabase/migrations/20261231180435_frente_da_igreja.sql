-- A frente da igreja no Google Street View, para as congregações que ainda não têm foto da fachada.
-- Guarda só o endereço da janela do Google (a forma de incorporar), nunca a imagem.
alter table public.congregacoes
  add column vista_rua text not null default ''
  check (vista_rua ~ '^(https://www\.google\.com/maps/embed\?pb=[A-Za-z0-9!_.:%-]+)?$');
