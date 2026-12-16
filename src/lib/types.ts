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

export interface Recorrente {
  id: string
  descricao: string
  valor: number
  tipo: 'despesa' | 'receita'
  conta_id: string
  categoria_id: string | null
  dia_do_mes: number
  ativo: boolean
}

export interface Investimento {
  id: string
  nome: string
  tipo: 'cdi' | 'acao'
  valor_aplicado: number | null
  percentual_cdi: number | null
  data_aplicacao: string | null
  ticker: string | null
  quantidade: number | null
  preco_medio: number | null
}

export interface Meta {
  id: string
  nome: string
  area: 'financeiro' | 'pessoal'
  tipo: 'dinheiro' | 'contagem'
  alvo: number
  atual: number
  prazo: string | null
}

export interface Pendencia {
  id: string
  pessoa: string
  descricao: string | null
  valor: number
  sentido: 'me_deve' | 'eu_devo'
  data: string
  quitado_em: string | null
}
