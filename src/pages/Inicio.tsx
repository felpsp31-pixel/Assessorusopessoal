import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { CartaoFatura } from '../components/Fatura'
import { LinhaLancamento } from '../components/LinhaLancamento'
import { lancamentosDoMes, listarCategorias, listarContas, resumir, ultimosLancamentos } from '../lib/data'
import { moeda, nomeMes } from '../lib/format'
import type { Categoria, Conta, Lancamento } from '../lib/types'

const NOME = 'Felipe'

function saudacao() {
  const h = new Date().getHours()
  return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'
}

export function Inicio() {
  const agora = new Date()
  const [contas, setContas] = useState<Conta[]>([])
  const [categorias, setCategorias] = useState<Categoria[]>([])
  const [doMes, setDoMes] = useState<Lancamento[]>([])
  const [ultimos, setUltimos] = useState<Lancamento[]>([])
  const [carregado, setCarregado] = useState(false)
  const [erro, setErro] = useState('')

  useEffect(() => {
    Promise.all([listarContas(), listarCategorias(), lancamentosDoMes(agora.getFullYear(), agora.getMonth()), ultimosLancamentos(5)])
      .then(([c, cat, m, u]) => {
        setContas(c)
        setCategorias(cat)
        setDoMes(m)
        setUltimos(u)
      })
      .catch((e) => setErro(e.message))
      .finally(() => setCarregado(true))
  }, [])

  const resumo = useMemo(() => resumir(doMes, contas), [doMes, contas])
  const mapaContas = useMemo(() => new Map(contas.map((c) => [c.id, c])), [contas])
  const mapaCats = useMemo(() => new Map(categorias.map((c) => [c.id, c])), [categorias])
  const cartoes = contas.filter((c) => c.tipo === 'cartao')
  const dataTexto = agora.toLocaleDateString('pt-BR', { weekday: 'short', day: 'numeric', month: 'short' })

  return (
    <main className="pagina">
      <div className="topo">
        <div>
          <div className="sub">{dataTexto}</div>
          <h1>
            {saudacao()}, {NOME}
          </h1>
        </div>
      </div>

      {erro && <div className="erro">{erro}</div>}

      <div className="bloco destaque" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <span className="rotulo">Sobra em {nomeMes(agora.getMonth())}</span>
        <span className="numero grande">{moeda(resumo.sobra)}</span>
        <span style={{ fontSize: 13 }}>
          Entrou {moeda(resumo.entrou)} · saiu {moeda(resumo.saiu)}
        </span>
      </div>

      {carregado && contas.length === 0 && (
        <div className="dica">
          Comece cadastrando suas contas e cartões. <Link to="/contas">Cadastrar agora</Link>
        </div>
      )}

      {cartoes.length > 0 && (
        <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <h2>Faturas</h2>
          <div className="grade-2">
            {cartoes.map((c) => (
              <CartaoFatura key={c.id} conta={c} />
            ))}
          </div>
        </section>
      )}

      <section className="bloco">
        <div className="cab" style={{ marginBottom: 4 }}>
          <h2>Últimos lançamentos</h2>
          <Link to="/financas" style={{ fontSize: 13 }}>
            Ver o mês
          </Link>
        </div>
        <div className="lista">
          {ultimos.map((l) => (
            <LinhaLancamento key={l.id} l={l} contas={mapaContas} categorias={mapaCats} />
          ))}
          {carregado && ultimos.length === 0 && <div className="vazio">Nada lançado ainda. Toque no + para começar.</div>}
        </div>
      </section>
    </main>
  )
}
