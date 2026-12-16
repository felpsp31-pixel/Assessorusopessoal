export type TipoConta = 'corrente' | 'cartao' | 'carteira'
export type TipoLancamento = 'despesa' | 'receita' | 'transferencia'

export interface Conta {
  id: string
  nome: string
  tipo: TipoConta
  cor: string | null
  dia_vencimento: number | null
  dias_fechamento_antes: number
  ativa: boolean
}

export interface Categoria {
  id: string
  nome: string
  tipo: 'despesa' | 'receita'
  cor: string | null
  limite_mensal: number | null
}

export interface Lancamento {
  id: string
  descricao: string
  valor: number
  tipo: TipoLancamento
  data: string
  conta_id: string
  conta_destino_id: string | null
  categoria_id: string | null
  fatura_vencimento: string | null
  compra_id: string | null
  parcela_num: number
  parcela_total: number
  origem: string
  recibo_path?: string | null
  reembolsavel: boolean
}

export interface StatusFatura {
  vencimento: string
  fechamento: string
  situacao: 'aberta' | 'fechada'
  dias_para_fechar: number | null
  dias_para_vencer: number
  valor: number
  compra_hoje_cai_em: string
}
