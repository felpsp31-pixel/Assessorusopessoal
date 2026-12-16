import { useEffect, useState } from 'react'
import { NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom'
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
import { Importar } from './pages/Importar'
import { Metas } from './pages/Metas'
import { Categorias } from './pages/Categorias'
import { Pendencias } from './pages/Pendencias'
import { Mais } from './pages/Mais'
import { Trava } from './components/Trava'
import { configTrava, marcarSaida, marcarVolta } from './lib/trava'

export function App() {
  const location = useLocation()
  const [sessao, setSessao] = useState<Session | null | undefined>(undefined)
  const [destravado, setDestravado] = useState(() => !configTrava())

  // Trava: pede de novo depois de 5 min com o app em segundo plano
  useEffect(() => {
    const aoMudar = () => {
      if (document.visibilityState === 'hidden') marcarSaida()
      else if (marcarVolta() && configTrava()) setDestravado(false)
    }
    document.addEventListener('visibilitychange', aoMudar)
    return () => document.removeEventListener('visibilitychange', aoMudar)
  }, [])

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSessao(data.session))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSessao(s))
    return () => data.subscription.unsubscribe()
  }, [])

  if (sessao === undefined) return null
  if (!sessao) return <Login />
  if (!destravado && configTrava()) return <Trava onDestravar={() => setDestravado(true)} />

  return (
    <div className="app">
      <Routes>
        <Route path="/" element={<Inicio />} />
        <Route path="/financas" element={<Financas />} />
        <Route path="/contas" element={<Contas />} />
        <Route path="/lancar" element={<Lancar />} />
        <Route path="/recorrentes" element={<Recorrentes />} />
        <Route path="/investimentos" element={<Investimentos />} />
        <Route path="/importar" element={<Importar />} />
        <Route path="/metas" element={<Metas />} />
        <Route path="/categorias" element={<Categorias />} />
        <Route path="/pendencias" element={<Pendencias />} />
        <Route path="/mais" element={<Mais />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <nav className="nav" aria-label="Navegação principal">
        <div className="marca">
          <img src="/icon.svg" alt="" width={32} height={32} style={{ borderRadius: 10 }} />
          Assessor
        </div>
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
            <span className="so-pc">Novo lançamento</span>
          </NavLink>
          <NavLink to="/mais" className={({ isActive }) => (isActive || ['/contas', '/importar', '/recorrentes', '/investimentos', '/metas', '/categorias', '/pendencias'].some((p) => location.pathname.startsWith(p)) ? 'active' : '')}>
            <Icon nome="mais3" />
            Mais
          </NavLink>
        </div>
      </nav>
    </div>
  )
}
