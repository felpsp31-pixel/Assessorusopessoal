import { useEffect, useState } from 'react'
import { statusFatura } from '../lib/data'
import { diaMes, hoje, moeda, plural } from '../lib/format'
import type { Conta, StatusFatura } from '../lib/types'

/** Situação da fatura de um cartão: aberta/fechada, valor e prazos. */
export function useFatura(conta: Conta, versao = 0) {
  const [st, setSt] = useState<StatusFatura | null>(null)
  useEffect(() => {
    let vivo = true
    statusFatura(conta.id, hoje()).then((s) => vivo && setSt(s)).catch(() => vivo && setSt(null))
    return () => {
      vivo = false
    }
  }, [conta.id, conta.dia_vencimento, conta.dias_fechamento_antes, versao])
  return st
}

export function textoSituacao(st: StatusFatura): string {
  if (st.situacao === 'fechada') {
    return st.dias_para_vencer === 0 ? 'Fechada · vence hoje' : `Fechada · vence em ${plural(st.dias_para_vencer, 'dia', 'dias')}`
  }
  const d = st.dias_para_fechar ?? 0
  return d === 1 ? 'Aberta · fecha amanhã' : `Aberta · fecha em ${d} dias`
}

export function CartaoFatura({ conta, versao }: { conta: Conta; versao?: number }) {
  const st = useFatura(conta, versao)
  return (
    <div className="bloco" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div className="cab">
        <span className="rotulo" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span className="bolinha" style={{ background: conta.cor ?? 'var(--suave)' }} />
          {conta.nome}
        </span>
        {st && <span className={`etiqueta ${st.situacao}`}>{st.situacao === 'aberta' ? 'Aberta' : 'Fechada'}</span>}
      </div>
      <span className="numero">{st ? moeda(Number(st.valor)) : '—'}</span>
      {st && (
        <>
          <span className={`pequeno ${st.situacao === 'fechada' ? 'aviso' : ''}`}>
            {textoSituacao(st)} ({diaMes(st.vencimento)})
          </span>
          {st.situacao === 'fechada' && (
            <span className="pequeno">Compra hoje cai na fatura de {diaMes(st.compra_hoje_cai_em)}</span>
          )}
        </>
      )}
    </div>
  )
}
