import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { LinhaLancamento } from '../components/LinhaLancamento'
import { excluirLancamento, lancamentosDoMes, listarCategorias, listarContas, resumir, usoDosLimites } from '../lib/data'
import { corDoUso } from './Categorias'
import { moeda, nomeMes } from '../lib/format'
import type { Categoria, Conta, Lancamento } from '../lib/types'

const COR_SOBRA = '#C6F36B'

export function Financas() {
  const agora = new Date()
  const [ano, setAno] = useState(agora.getFullYear())
  const [mes, setMes] = useState(agora.getMonth())
  const [contas, setContas] = useState<Conta[]>([])
  const [categorias, setCategorias] = useState<Categoria[]>([])
  const [lancs, setLancs] = useState<Lancamento[]>([])
  const [carregado, setCarregado] = useState(false)
  const [erro, setErro] = useState('')

  const carregar = useCallback(() => {
    setErro('')
    Promise.all([listarContas(), listarCategorias(), lancamentosDoMes(ano, mes)])
      .then(([c, cat, l]) => {
        setContas(c)
        setCategorias(cat)
        setLancs(l)
      })
      .catch((e) => setErro(e.message))
      .finally(() => setCarregado(true))
  }, [ano, mes])

  useEffect(carregar, [carregar])

  function mudarMes(delta: number) {
    const d = new Date(ano, mes + delta, 1)
    setAno(d.getFullYear())
    setMes(d.getMonth())
  }

  async function excluir(l: Lancamento) {
    let todas = false
    if (l.parcela_total > 1) {
      todas = window.confirm(`"${l.descricao}" tem ${l.parcela_total} parcelas.\n\nOK = apagar todas\nCancelar = apagar só esta`)
    } else if (!window.confirm(`Apagar "${l.descricao}"?`)) {
      return
    }
    try {
      await excluirLancamento(l, todas)
      carregar()
    } catch (e) {
      setErro((e as Error).message)
    }
  }

  const resumo = useMemo(() => resumir(lancs, contas), [lancs, contas])
  const limites = useMemo(() => usoDosLimites(lancs, categorias), [lancs, categorias])
  const mapaContas = useMemo(() => new Map(contas.map((c) => [c.id, c])), [contas])
  const mapaCats = useMemo(() => new Map(categorias.map((c) => [c.id, c])), [categorias])

  // Base da distribuição: a renda do mês; sem renda lançada, o total gasto.
  const base = resumo.entrou > 0 ? Math.max(resumo.entrou, resumo.saiu) : resumo.saiu
  const fatias = [
    ...resumo.porConta.map((p) => ({ nome: p.conta.nome, cor: p.conta.cor ?? '#9AA39D', valor: p.valor })),
    ...(resumo.sobra > 0 ? [{ nome: 'Sobra', cor: COR_SOBRA, valor: resumo.sobra }] : []),
  ]
  const pct = (v: number) => (base > 0 ? Math.round((v / base) * 100) : 0)

  return (
    <main className="pagina painel">
      <div className="topo largo">
        <h1>Finanças</h1>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <button className="icone-btn sem-borda" aria-label="Mês anterior" onClick={() => mudarMes(-1)}>
            <Icon nome="esq" />
          </button>
          <span style={{ fontWeight: 600, minWidth: 96, textAlign: 'center', textTransform: 'capitalize' }}>
            {nomeMes(mes)} {ano !== agora.getFullYear() ? ano : ''}
          </span>
          <button className="icone-btn sem-borda" aria-label="Próximo mês" onClick={() => mudarMes(1)}>
            <Icon nome="dir" />
          </button>
        </div>
      </div>

      <div className="grade-2 largo">
        <Link to="/recorrentes" className="botao sec peq">Recorrentes</Link>
        <Link to="/investimentos" className="botao sec peq">Investimentos</Link>
      </div>

      {erro && <div className="erro largo">{erro}</div>}

      <div className="bloco destaque" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <span className="rotulo">Sobra</span>
        <span className="numero grande">{moeda(resumo.sobra)}</span>
      </div>
      <div className="grade-2">
        <div className="bloco">
          <div className="rotulo">Entrou</div>
          <div className="numero">{moeda(resumo.entrou)}</div>
        </div>
        <div className="bloco">
          <div className="rotulo">Saiu</div>
          <div className="numero">{moeda(resumo.saiu)}</div>
        </div>
      </div>

      <div className="coluna">
      {fatias.length > 0 && (
        <section className="bloco" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h2>Pra onde vai sua renda</h2>
          <div className="barra" role="img" aria-label="Distribuição dos gastos por conta">
            {fatias.map((f) => (
              <div key={f.nome} style={{ width: `${pct(f.valor)}%`, background: f.cor }} />
            ))}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {fatias.map((f) => (
              <div key={f.nome} style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 14 }}>
                <span className="bolinha" style={{ background: f.cor }} />
                <span style={{ flex: 1 }}>{f.nome}</span>
                <span className="pequeno" style={{ width: 40, textAlign: 'right' }}>{pct(f.valor)}%</span>
                <span style={{ fontWeight: 600, width: 104, textAlign: 'right' }}>{moeda(f.valor)}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {limites.length > 0 && (
        <section className="bloco" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="cab">
            <h2>Limites</h2>
            <Link to="/categorias" style={{ fontSize: 13 }}>Ajustar</Link>
          </div>
          {limites.map((u) => (
            <div key={u.categoria.id} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div className="cab" style={{ fontSize: 14 }}>
                <span>{u.categoria.nome}</span>
                <span style={{ color: corDoUso(u.pct) }}>
                  {moeda(u.gasto)} de {moeda(Number(u.categoria.limite_mensal))}
                </span>
              </div>
              <div style={{ height: 8, borderRadius: 4, background: 'var(--borda)' }}>
                <div style={{ width: `${Math.min(100, u.pct)}%`, height: '100%', borderRadius: 4, background: corDoUso(u.pct) }} />
              </div>
            </div>
          ))}
        </section>
      )}

      </div>

      <section className="bloco">
        <h2 style={{ marginBottom: 4 }}>Lançamentos</h2>
        <div className="lista">
          {lancs.map((l) => (
            <LinhaLancamento key={l.id} l={l} contas={mapaContas} categorias={mapaCats} onExcluir={excluir} />
          ))}
          {carregado && lancs.length === 0 && <div className="vazio">Nenhum lançamento neste mês.</div>}
        </div>
        <p className="pequeno" style={{ margin: '8px 0 0' }}>
          Compras no cartão aparecem no mês em que a fatura vence.
        </p>
      </section>
    </main>
  )
}
