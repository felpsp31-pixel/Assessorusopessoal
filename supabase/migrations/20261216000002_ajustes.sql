-- Ajustes apontados pela verificação de segurança e desempenho do Supabase.

-- rls_auto_enable é a trava do Supabase que liga o RLS em toda tabela nova.
-- Ela continua funcionando; só não pode mais ser chamada pela API.
revoke execute on function public.rls_auto_enable() from public, anon, authenticated;

-- Índices nas chaves estrangeiras
create index if not exists categorias_user_id    on public.categorias (user_id);
create index if not exists contas_user_id        on public.contas (user_id);
create index if not exists investimentos_user_id on public.investimentos (user_id);
create index if not exists metas_user_id         on public.metas (user_id);
create index if not exists recorrentes_user_id   on public.recorrentes (user_id);
create index if not exists recorrentes_conta     on public.recorrentes (conta_id);
create index if not exists recorrentes_categoria on public.recorrentes (categoria_id);
create index if not exists lancamentos_categoria on public.lancamentos (categoria_id);
create index if not exists lancamentos_destino   on public.lancamentos (conta_destino_id);
create index if not exists lancamentos_recorrente on public.lancamentos (recorrente_id);
