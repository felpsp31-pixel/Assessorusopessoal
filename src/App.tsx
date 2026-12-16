import { useEffect, useState } from 'react'
import { NavLink, Navigate, Route, Routes } from 'react-router-dom'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './lib/supabase'
import { Icon } from './components/Icon'
import { Login } from './pages/Login'
import { Inicio } from './pages/Inicio'
import { Financas } from './pages/Financas'
import { Contas } from './pages/Contas'
import { Lancar } from './pages/Lancar'
import { Recorrentes } from './pages/Recorrentes'
import { Investimentos } from './pages/Investimentos'

export function App() {
  const [sessao, setSessao] = useState<Session | null | undefined>(undefined)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSessao(data.session))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSessao(s))
    return () => data.subscription.unsubscribe()
  }, [])

  if (sessao === undefined) return null
  if (!sessao) return <Login />

  return (
    <div className="app">
      <Routes>
        <Route path="/" element={<Inicio />} />
        <Route path="/financas" element={<Financas />} />
        <Route path="/contas" element={<Contas />} />
        <Route path="/lancar" element={<Lancar />} />
        <Route path="/recorrentes" element={<Recorrentes />} />
        <Route path="/investimentos" element={<Investimentos />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <nav className="nav" aria-label="Navegação principal">
        <div className="nav-itens">
          <NavLink to="/" end>
            <Icon nome="inicio" />
            Início
          </NavLink>
          <NavLink to="/financas">
            <Icon nome="financas" />
            Finanças
          </NavLink>
          <NavLink to="/lancar" className="lancar" aria-label="Novo lançamento">
            <Icon nome="mais" tamanho={24} />
          </NavLink>
          <NavLink to="/contas">
            <Icon nome="contas" />
            Contas
          </NavLink>
        </div>
      </nav>
    </div>
  )
}
