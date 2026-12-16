import { supabase } from './supabase'
import { limitesMes } from './format'
import type { Categoria, Conta, Lancamento, StatusFatura } from './types'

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
