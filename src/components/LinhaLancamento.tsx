import { diaMes, moeda } from '../lib/format'
import type { Categoria, Conta, Lancamento } from '../lib/types'
import { Icon } from './Icon'

const ORIGEM: Record<string, string> = {
  audio: 'por áudio',
  foto: 'por foto',
  importado: 'importado',
  recorrente: 'recorrente',
}

interface Props {
  l: Lancamento
  contas: Map<string, Conta>
  categorias?: Map<string, Categoria>
  onExcluir?: (l: Lancamento) => void
}

export function LinhaLancamento({ l, contas, categorias, onExcluir }: Props) {
  const conta = contas.get(l.conta_id)
  const destino = l.conta_destino_id ? contas.get(l.conta_destino_id) : undefined
  const cat = l.categoria_id ? categorias?.get(l.categoria_id) : undefined

  const partes = [diaMes(l.data)]
  if (l.tipo === 'transferencia') partes.push(`${conta?.nome ?? '?'} → ${destino?.nome ?? '?'}`)
  else if (conta) partes.push(conta.nome)
  if (cat) partes.push(cat.nome)
  if (l.parcela_total > 1) partes.push(`${l.parcela_num}/${l.parcela_total}`)
  if (ORIGEM[l.origem]) partes.push(ORIGEM[l.origem])
  if (l.reembolsavel) partes.push('reembolsável')

  const sinal = l.tipo === 'receita' ? '+' : l.tipo === 'despesa' ? '−' : ''
  const cor = l.tipo === 'receita' ? 'ok' : l.tipo === 'transferencia' ? 'pequeno' : ''

  return (
    <div className="linha">
      <span className="bolinha" style={{ background: cat?.cor ?? conta?.cor ?? 'var(--borda)' }} />
      <div className="meio">
        <span className="titulo">{l.descricao}</span>
        <span className="pequeno">{partes.join(' · ')}</span>
      </div>
      <span className={cor} style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>
        {sinal}
        {moeda(Number(l.valor))}
      </span>
      {onExcluir && (
        <button className="icone-btn sem-borda" aria-label={`Excluir ${l.descricao}`} onClick={() => onExcluir(l)}>
          <Icon nome="lixo" tamanho={18} />
        </button>
      )}
    </div>
  )
}
