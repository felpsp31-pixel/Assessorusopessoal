import { supabase } from './supabase'
import { hoje, limitesMes } from './format'
import type { Categoria, Conta, Investimento, Lancamento, Meta, Pendencia, Recorrente, StatusFatura } from './types'

function ok<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message)
  return res.data as T
}

export async function listarContas(): Promise<Conta[]> {
  return ok(await supabase.from('contas').select('*').eq('ativa', true).order('criado_em'))
}

export async function criarConta(c: Partial<Conta>) {
  ok(await supabase.from('contas').insert(c))
}

export async function atualizarConta(id: string, c: Partial<Conta>) {
  ok(await supabase.from('contas').update(c).eq('id', id))
}

export async function arquivarConta(id: string) {
  ok(await supabase.from('contas').update({ ativa: false }).eq('id', id))
}

export async function listarCategorias(): Promise<Categoria[]> {
  return ok(await supabase.from('categorias').select('*').order('nome'))
}

export async function statusFatura(contaId: string, data: string): Promise<StatusFatura | null> {
  const linhas = ok<StatusFatura[]>(await supabase.rpc('status_fatura', { p_conta: contaId, p_data: data }))
  return linhas[0] ?? null
}

export async function faturaDaCompra(contaId: string, data: string): Promise<string | null> {
  return ok<string | null>(await supabase.rpc('fatura_da_compra', { p_conta: contaId, p_data: data }))
}

/**
 * Lançamentos que pesam no mês: no cartão conta o mês em que a fatura vence;
 * nas outras contas, o dia do lançamento.
 */
export async function lancamentosDoMes(ano: number, mes: number): Promise<Lancamento[]> {
  await garantirRecorrentes()
  const { inicio, fim } = limitesMes(ano, mes)
  return ok(
    await supabase
      .from('lancamentos')
      .select('*')
      .or(
        `and(fatura_vencimento.gte.${inicio},fatura_vencimento.lte.${fim}),` +
          `and(fatura_vencimento.is.null,data.gte.${inicio},data.lte.${fim})`,
      )
      .order('data', { ascending: false })
      .order('criado_em', { ascending: false }),
  )
}

export async function ultimosLancamentos(n = 5): Promise<Lancamento[]> {
  return ok(await supabase.from('lancamentos').select('*').order('criado_em', { ascending: false }).limit(n))
}

export async function criarLancamentos(linhas: Partial<Lancamento>[]) {
  ok(await supabase.from('lancamentos').insert(linhas))
}

export async function excluirLancamento(l: Lancamento, todasParcelas: boolean) {
  const q = supabase.from('lancamentos').delete()
  ok(await (todasParcelas && l.compra_id ? q.eq('compra_id', l.compra_id) : q.eq('id', l.id)))
}

export interface Resumo {
  entrou: number
  saiu: number
  sobra: number
  porConta: { conta: Conta; valor: number }[]
}

/** Totais do mês. Transferências (como pagar a fatura) não contam. */
export function resumir(lancs: Lancamento[], contas: Conta[]): Resumo {
  let entrou = 0
  let saiu = 0
  const mapa = new Map<string, number>()
  for (const l of lancs) {
    if (l.tipo === 'receita') entrou += Number(l.valor)
    if (l.tipo === 'despesa') {
      saiu += Number(l.valor)
      mapa.set(l.conta_id, (mapa.get(l.conta_id) ?? 0) + Number(l.valor))
    }
  }
  const porConta = contas
    .filter((c) => mapa.has(c.id))
    .map((conta) => ({ conta, valor: mapa.get(conta.id)! }))
    .sort((a, b) => b.valor - a.valor)
  return { entrou, saiu, sobra: entrou - saiu, porConta }
}

// ---------- Recorrentes ----------

export async function listarRecorrentes(): Promise<Recorrente[]> {
  return ok(await supabase.from('recorrentes').select('*').order('dia_do_mes'))
}

export async function salvarRecorrente(r: Partial<Recorrente>, id?: string) {
  ok(await (id ? supabase.from('recorrentes').update(r).eq('id', id) : supabase.from('recorrentes').insert(r)))
}

export async function excluirRecorrente(id: string) {
  ok(await supabase.from('recorrentes').delete().eq('id', id))
}

let geracao: Promise<number> | null = null
/** Roda a geração dos recorrentes uma vez por abertura do app. */
function garantirRecorrentes() {
  geracao ??= gerarRecorrentes().catch(() => 0)
  return geracao
}

/** Cria os lançamentos recorrentes do mês que ainda faltam. */
export async function gerarRecorrentes(): Promise<number> {
  return ok<number>(await supabase.rpc('gerar_recorrentes', { p_hoje: hoje() }))
}

// ---------- Investimentos ----------

export async function listarInvestimentos(): Promise<Investimento[]> {
  return ok(await supabase.from('investimentos').select('*').order('criado_em'))
}

export async function salvarInvestimento(i: Partial<Investimento>) {
  ok(await supabase.from('investimentos').insert(i))
}

export async function excluirInvestimento(id: string) {
  ok(await supabase.from('investimentos').delete().eq('id', id))
}

export interface Cotacoes {
  cdi: Record<string, { valor_atual: number }>
  precos: Record<string, number>
  atualizado_em: string
}

export async function buscarCotacoes(invs: Investimento[]): Promise<Cotacoes> {
  const body = {
    cdi: invs
      .filter((i) => i.tipo === 'cdi')
      .map((i) => ({ id: i.id, valor_aplicado: Number(i.valor_aplicado), percentual_cdi: Number(i.percentual_cdi), data_aplicacao: i.data_aplicacao })),
    tickers: invs.filter((i) => i.tipo === 'acao').map((i) => i.ticker),
  }
  const { data, error } = await supabase.functions.invoke('cotacoes', { body })
  if (error) throw new Error(error.message)
  if (data?.erro) throw new Error(data.erro)
  return data as Cotacoes
}

export async function lancamentosDaFatura(contaId: string, vencimento: string): Promise<Lancamento[]> {
  return ok(await supabase.from('lancamentos').select('*').eq('conta_id', contaId).eq('fatura_vencimento', vencimento))
}

// ---------- Categorias ----------

export async function salvarCategoria(c: Partial<Categoria>, id?: string) {
  ok(await (id ? supabase.from('categorias').update(c).eq('id', id) : supabase.from('categorias').insert(c)))
}

export async function excluirCategoria(id: string) {
  ok(await supabase.from('categorias').delete().eq('id', id))
}

export interface UsoCategoria {
  categoria: Categoria
  gasto: number
  pct: number // 0-100+, só para quem tem limite
}

/** Quanto cada categoria com limite já gastou no mês. */
export function usoDosLimites(lancs: Lancamento[], categorias: Categoria[]): UsoCategoria[] {
  const gasto = new Map<string, number>()
  for (const l of lancs) if (l.tipo === 'despesa' && l.categoria_id) gasto.set(l.categoria_id, (gasto.get(l.categoria_id) ?? 0) + Number(l.valor))
  return categorias
    .filter((c) => c.limite_mensal && Number(c.limite_mensal) > 0)
    .map((c) => {
      const g = gasto.get(c.id) ?? 0
      return { categoria: c, gasto: g, pct: (g / Number(c.limite_mensal)) * 100 }
    })
    .sort((a, b) => b.pct - a.pct)
}

/** Gasto por categoria (todas), maior primeiro. */
export function gastoPorCategoria(lancs: Lancamento[], categorias: Categoria[]) {
  const mapa = new Map<string, number>()
  for (const l of lancs) if (l.tipo === 'despesa') mapa.set(l.categoria_id ?? '', (mapa.get(l.categoria_id ?? '') ?? 0) + Number(l.valor))
  return [...mapa.entries()]
    .map(([id, valor]) => ({ nome: categorias.find((c) => c.id === id)?.nome ?? 'Sem categoria', valor }))
    .sort((a, b) => b.valor - a.valor)
}

// ---------- Metas ----------

export async function listarMetas(): Promise<Meta[]> {
  return ok(await supabase.from('metas').select('*').order('criado_em'))
}

export async function salvarMeta(m: Partial<Meta>, id?: string) {
  ok(await (id ? supabase.from('metas').update(m).eq('id', id) : supabase.from('metas').insert(m)))
}

export async function excluirMeta(id: string) {
  ok(await supabase.from('metas').delete().eq('id', id))
}

// ---------- Quem me deve ----------

export async function listarPendencias(): Promise<Pendencia[]> {
  return ok(await supabase.from('pendencias').select('*').order('data', { ascending: false }))
}

export async function salvarPendencia(p: Partial<Pendencia>, id?: string) {
  ok(await (id ? supabase.from('pendencias').update(p).eq('id', id) : supabase.from('pendencias').insert(p)))
}

export async function excluirPendencia(id: string) {
  ok(await supabase.from('pendencias').delete().eq('id', id))
}
