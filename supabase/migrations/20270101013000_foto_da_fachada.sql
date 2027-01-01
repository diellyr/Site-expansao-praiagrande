-- A foto da congregação pode ser da fachada ou de outra coisa, como um culto. Só a da fachada representa a frente da igreja
-- na lista. Quando não é, quem mostra a frente é a vista da rua (vista_rua), e a foto continua na página da congregação.
alter table public.congregacoes
  add column capa_fachada boolean not null default true;
