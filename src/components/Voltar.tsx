import type { ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { Icon } from './Icon'

/** Cabeçalho de tela interna: botão de voltar + título. */
export function Voltar({ titulo, children }: { titulo: string; children?: ReactNode }) {
  const navegar = useNavigate()
  return (
    <div className="topo">
      <button className="icone-btn sem-borda" aria-label="Voltar" onClick={() => (window.history.length > 1 ? navegar(-1) : navegar('/mais'))}>
        <Icon nome="voltar" />
      </button>
      <h1 style={{ flex: 1 }}>{titulo}</h1>
      {children}
    </div>
  )
}
