-- Assessor pessoal — banco da Fase 1 (financeiro)
-- Rodar no Supabase: SQL Editor > New query > colar tudo > Run.
-- Cada registro pertence a um usuário e o RLS garante que só ele vê.

-- ============================================================
-- Funções de apoio
-- ============================================================

-- Data com o dia pedido dentro do mês de "mes"; se o mês for curto,
-- usa o último dia (ex.: dia 31 em fevereiro vira 28/29).
create or replace function public.dia_no_mes(mes date, dia int)
returns date
language sql
immutable
set search_path = ''
as $$
  select date_trunc('month', mes)::date
         + (least(dia, extract(day from (date_trunc('month', mes) + interval '1 month - 1 day'))::int) - 1);
$$;

-- ============================================================
-- Tabelas
-- ============================================================

create table public.contas (
  id                     uuid primary key default gen_random_uuid(),
  user_id                uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nome                   text not null,                       -- "Cartão Inter", "Conta Inter"
  tipo                   text not null check (tipo in ('corrente', 'cartao', 'carteira')),
  cor                    text,                                -- cor no gráfico de distribuição
  dia_vencimento         int check (dia_vencimento between 1 and 31),
  dias_fechamento_antes  int not null default 7 check (dias_fechamento_antes between 1 and 25),
  limite                 numeric(12,2),
  ativa                  boolean not null default true,
  criado_em              timestamptz not null default now(),
  constraint cartao_tem_vencimento check (tipo <> 'cartao' or dia_vencimento is not null)
);

create table public.categorias (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nome           text not null,
  tipo           text not null default 'despesa' check (tipo in ('despesa', 'receita')),
  cor            text,
  limite_mensal  numeric(12,2),                               -- avisa em 80% e 100%
  criado_em      timestamptz not null default now()
);

create table public.recorrentes (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  descricao     text not null,                                -- "Spotify"
  valor         numeric(12,2) not null check (valor > 0),
  tipo          text not null default 'despesa' check (tipo in ('despesa', 'receita')),
  conta_id      uuid not null references public.contas (id) on delete cascade,
  categoria_id  uuid references public.categorias (id) on delete set null,
  dia_do_mes    int not null check (dia_do_mes between 1 and 31),
  lembrar       boolean not null default false,               -- conta fixa com lembrete na véspera
  ativo         boolean not null default true,
  criado_em     timestamptz not null default now()
);

create table public.lancamentos (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null default auth.uid() references auth.users (id) on delete cascade,
  descricao          text not null,
  valor              numeric(12,2) not null check (valor > 0),  -- sempre positivo; o tipo diz o sentido
  -- transferencia = dinheiro entre contas suas (ex.: pagar a fatura). Não conta como gasto.
  tipo               text not null check (tipo in ('despesa', 'receita', 'transferencia')),
  data               date not null default current_date,      -- dia da compra
  conta_id           uuid not null references public.contas (id) on delete cascade,
  conta_destino_id   uuid references public.contas (id) on delete set null,
  categoria_id       uuid references public.categorias (id) on delete set null,
  fatura_vencimento  date,                                    -- preenchido sozinho em compras no cartão
  compra_id          uuid,                                    -- liga as parcelas da mesma compra
  parcela_num        int not null default 1,
  parcela_total      int not null default 1,
  origem             text not null default 'manual'
                     check (origem in ('manual', 'audio', 'foto', 'importado', 'recorrente')),
  recorrente_id      uuid references public.recorrentes (id) on delete set null,
  reembolsavel       boolean not null default false,          -- a empresa vai devolver
  observacao         text,
  criado_em          timestamptz not null default now(),
  constraint parcela_valida check (parcela_num between 1 and parcela_total),
  constraint transferencia_tem_destino check (tipo <> 'transferencia' or conta_destino_id is not null)
);

create index lancamentos_user_data on public.lancamentos (user_id, data desc);
create index lancamentos_fatura on public.lancamentos (conta_id, fatura_vencimento);

create table public.metas (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nome       text not null,                                   -- "Viagem", "200 treinos"
  area       text not null default 'financeiro' check (area in ('financeiro', 'pessoal')),
  tipo       text not null default 'dinheiro' check (tipo in ('dinheiro', 'contagem')),
  alvo       numeric(12,2) not null check (alvo > 0),
  atual      numeric(12,2) not null default 0,
  prazo      date,
  criado_em  timestamptz not null default now()
);

create table public.investimentos (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nome             text not null,                             -- "CDB Inter", "Petrobras"
  tipo             text not null check (tipo in ('cdi', 'acao')),
  -- renda fixa atrelada ao CDI
  valor_aplicado   numeric(12,2),
  percentual_cdi   numeric(6,2),                              -- 110 = 110% do CDI
  data_aplicacao   date,
  -- ações
  ticker           text,                                      -- "PETR4"
  quantidade       numeric(12,4),
  preco_medio      numeric(12,4),
  criado_em        timestamptz not null default now(),
  constraint cdi_completo  check (tipo <> 'cdi'  or (valor_aplicado is not null and percentual_cdi is not null and data_aplicacao is not null)),
  constraint acao_completa check (tipo <> 'acao' or (ticker is not null and quantidade is not null and preco_medio is not null))
);

-- ============================================================
-- Fatura do cartão: você informa só o vencimento
-- ============================================================

-- Em qual fatura (data de vencimento) cai uma compra feita em p_data.
-- O fechamento é o vencimento menos "dias_fechamento_antes".
-- Compra no dia do fechamento ou depois vai para a fatura seguinte.
create or replace function public.fatura_da_compra(p_conta uuid, p_data date)
returns date
language plpgsql
stable
set search_path = ''
as $$
declare
  c   public.contas;
  venc date;
begin
  select * into c from public.contas where id = p_conta;
  if c.tipo is distinct from 'cartao' then
    return null;
  end if;

  venc := public.dia_no_mes(p_data, c.dia_vencimento);
  loop
    if p_data < venc - c.dias_fechamento_antes then
      return venc;
    end if;
    venc := public.dia_no_mes((date_trunc('month', venc) + interval '1 month')::date, c.dia_vencimento);
  end loop;
end;
$$;

-- Situação da próxima fatura a vencer de um cartão.
create or replace function public.status_fatura(p_conta uuid, p_data date default current_date)
returns table (
  vencimento            date,
  fechamento            date,
  situacao              text,     -- 'aberta' ou 'fechada'
  dias_para_fechar      int,      -- null se já fechou
  dias_para_vencer      int,
  valor                 numeric,
  compra_hoje_cai_em    date      -- vencimento da fatura de uma compra feita em p_data
)
language plpgsql
stable
set search_path = ''
as $$
declare
  c     public.contas;
  venc  date;
  fech  date;
begin
  select * into c from public.contas where id = p_conta;
  if c.tipo is distinct from 'cartao' then
    return;
  end if;

  venc := public.dia_no_mes(p_data, c.dia_vencimento);
  if venc < p_data then
    venc := public.dia_no_mes((date_trunc('month', p_data) + interval '1 month')::date, c.dia_vencimento);
  end if;
  fech := venc - c.dias_fechamento_antes;

  return query
  select
    venc,
    fech,
    case when p_data >= fech then 'fechada' else 'aberta' end,
    case when p_data >= fech then null else fech - p_data end,
    venc - p_data,
    coalesce((
      select sum(case when l.tipo = 'receita' then -l.valor else l.valor end)
      from public.lancamentos l
      where l.conta_id = p_conta
        and l.fatura_vencimento = venc
        and l.tipo in ('despesa', 'receita')
    ), 0),
    public.fatura_da_compra(p_conta, p_data);
end;
$$;

-- Preenche a fatura sozinho quando o lançamento é no cartão.
-- Parcela 3 de 6 vai três faturas depois da 1ª, e assim por diante.
create or replace function public.preencher_fatura()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  primeira date;
  dia      int;
begin
  -- mudou data, cartão ou parcela: recalcula
  if tg_op = 'UPDATE'
     and (new.data, new.conta_id, new.parcela_num) is distinct from (old.data, old.conta_id, old.parcela_num) then
    new.fatura_vencimento := null;
  end if;

  if new.fatura_vencimento is null then
    primeira := public.fatura_da_compra(new.conta_id, new.data);
    if primeira is not null then
      select dia_vencimento into dia from public.contas where id = new.conta_id;
      new.fatura_vencimento := public.dia_no_mes(
        (date_trunc('month', primeira) + make_interval(months => new.parcela_num - 1))::date,
        dia
      );
    end if;
  end if;
  return new;
end;
$$;

create trigger lancamentos_preencher_fatura
before insert or update of data, conta_id, parcela_num on public.lancamentos
for each row execute function public.preencher_fatura();

-- ============================================================
-- Segurança (RLS): cada um vê e mexe só no que é seu
-- ============================================================

do $$
declare
  t text;
begin
  foreach t in array array['contas', 'categorias', 'recorrentes', 'lancamentos', 'metas', 'investimentos'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy "dono" on public.%I for all to authenticated
         using (user_id = (select auth.uid()))
         with check (user_id = (select auth.uid()))', t);
  end loop;
end;
$$;
