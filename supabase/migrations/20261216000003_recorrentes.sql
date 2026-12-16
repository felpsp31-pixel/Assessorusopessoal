-- Recorrentes (salário, Spotify...): o app cria o lançamento do mês sozinho.

-- No máximo um lançamento por recorrente em cada mês
create unique index if not exists lancamentos_recorrente_mes
  on public.lancamentos (recorrente_id, (date_trunc('month', data::timestamp)))
  where recorrente_id is not null;

-- Cria, para o usuário logado, os lançamentos do mês de p_hoje que ainda faltam.
create or replace function public.gerar_recorrentes(p_hoje date default current_date)
returns int
language plpgsql
set search_path = ''
as $$
declare
  criados int;
begin
  insert into public.lancamentos (descricao, valor, tipo, data, conta_id, categoria_id, origem, recorrente_id)
  select r.descricao, r.valor, r.tipo, public.dia_no_mes(p_hoje, r.dia_do_mes),
         r.conta_id, r.categoria_id, 'recorrente', r.id
  from public.recorrentes r
  where r.ativo
    and r.user_id = (select auth.uid())
    and date_trunc('month', r.criado_em) <= date_trunc('month', p_hoje::timestamp)
  on conflict do nothing;
  get diagnostics criados = row_count;
  return criados;
end;
$$;

revoke execute on function public.gerar_recorrentes(date) from public, anon;
grant execute on function public.gerar_recorrentes(date) to authenticated;
