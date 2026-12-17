-- Conexão com o Google Agenda. O token do Google fica só no servidor:
-- RLS ligado e nenhuma política, então o app (anon/authenticated) não lê esta tabela.
-- Só as funções do Supabase, com a chave de serviço, acessam.

create table public.google_conexoes (
  user_id        uuid primary key references auth.users (id) on delete cascade,
  email          text,
  refresh_token  text not null,
  calendario_id  text,
  conectado_em   timestamptz not null default now(),
  ultima_sinc    timestamptz
);

alter table public.google_conexoes enable row level security;
revoke all on public.google_conexoes from anon, authenticated;
