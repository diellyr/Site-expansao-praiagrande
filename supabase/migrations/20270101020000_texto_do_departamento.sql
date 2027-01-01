-- Texto comprido da página do departamento: o que é, para que existe e o perfil de quem serve. A descrição continua curta, para o
-- alto da página e a lista de departamentos. Uma linha começada com "# " abre uma parte com título.
alter table public.departamentos
  add column texto text not null default '';
