-- "Quem me deve" e "eu devo": dinheiro emprestado, conta rachada etc.

create table public.pendencias (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  pessoa      text not null,
  descricao   text,
  valor       numeric(12,2) not null check (valor > 0),
  sentido     text not null default 'me_deve' check (sentido in ('me_deve', 'eu_devo')),
  data        date not null default current_date,
  quitado_em  date,
  criado_em   timestamptz not null default now()
);

create index pendencias_user_id on public.pendencias (user_id);

alter table public.pendencias enable row level security;
create policy "dono" on public.pendencias for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
