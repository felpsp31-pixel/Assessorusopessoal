import { supabase } from './supabase'

function baixar(nome: string, conteudo: string, tipo: string) {
  const url = URL.createObjectURL(new Blob([conteudo], { type: tipo }))
  const a = document.createElement('a')
  a.href = url
  a.download = nome
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

const celula = (v: unknown) => {
  const s = v === null || v === undefined ? '' : String(v)
  return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/** Planilha com todos os lançamentos (abre no Excel e no Google Planilhas). */
export async function exportarLancamentos() {
  const [{ data: l, error }, { data: contas }, { data: cats }] = await Promise.all([
    supabase.from('lancamentos').select('*').order('data'),
    supabase.from('contas').select('id,nome'),
    supabase.from('categorias').select('id,nome'),
  ])
  if (error) throw new Error(error.message)
  const nomeConta = new Map((contas ?? []).map((c) => [c.id, c.nome]))
  const nomeCat = new Map((cats ?? []).map((c) => [c.id, c.nome]))
  const cab = ['Data', 'Descrição', 'Tipo', 'Valor', 'Conta', 'Conta destino', 'Categoria', 'Fatura (vencimento)', 'Parcela', 'Origem', 'Reembolsável']
  const linhas = (l ?? []).map((x) => [
    x.data,
    x.descricao,
    x.tipo,
    String(x.valor).replace('.', ','),
    nomeConta.get(x.conta_id) ?? '',
    x.conta_destino_id ? nomeConta.get(x.conta_destino_id) ?? '' : '',
    x.categoria_id ? nomeCat.get(x.categoria_id) ?? '' : '',
    x.fatura_vencimento ?? '',
    x.parcela_total > 1 ? `${x.parcela_num}/${x.parcela_total}` : '',
    x.origem,
    x.reembolsavel ? 'sim' : '',
  ])
  const csv = '﻿' + [cab, ...linhas].map((r) => r.map(celula).join(';')).join('\r\n')
  baixar(`assessor-lancamentos-${new Date().toISOString().slice(0, 10)}.csv`, csv, 'text/csv;charset=utf-8')
}

/** Cópia completa de tudo, para guardar como backup. */
export async function exportarTudo() {
  const tabelas = ['contas', 'categorias', 'lancamentos', 'recorrentes', 'metas', 'investimentos', 'pendencias']
  const saida: Record<string, unknown> = { exportado_em: new Date().toISOString() }
  for (const t of tabelas) {
    const { data, error } = await supabase.from(t).select('*')
    if (error) throw new Error(`${t}: ${error.message}`)
    saida[t] = data
  }
  baixar(`assessor-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(saida, null, 2), 'application/json')
}
