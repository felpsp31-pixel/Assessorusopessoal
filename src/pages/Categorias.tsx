import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Icon } from '../components/Icon'
import { Voltar } from '../components/Voltar'
import { excluirCategoria, lancamentosDoMes, listarCategorias, salvarCategoria, usoDosLimites } from '../lib/data'
import { lerValor, moeda } from '../lib/format'
import type { Categoria, Lancamento } from '../lib/types'

const CORES = ['#FF9A3D', '#5AB0FF', '#B388FF', '#3DD6C4', '#FF6B8B', '#E8C547', '#7BE495', '#9AA9FF']

export function corDoUso(pct: number) {
  return pct >= 100 ? 'var(--perigo)' : pct >= 80 ? 'var(--alerta)' : 'var(--limao)'
}

function Limite({ c, onSalvo }: { c: Categoria; onSalvo: () => void }) {
  const [texto, setTexto] = useState(c.limite_mensal ? Number(c.limite_mensal).toFixed(2).replace('.', ',') : '')
  const [estado, setEstado] = useState('')
  async function salvar() {
    const v = texto.trim() ? lerValor(texto) : null
    if (v !== null && !(v > 0)) return setEstado('valor inválido')
    if ((v ?? null) === (c.limite_mensal ? Number(c.limite_mensal) : null)) return
    try {
      await salvarCategoria({ limite_mensal: v }, c.id)
      setEstado('salvo')
      onSalvo()
    } catch (e) {
      setEstado((e as Error).message)
    }
  }
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
      <input aria-label={`Limite mensal de ${c.nome}`} inputMode="decimal" placeholder="Sem limite" value={texto} onChange={(e) => { setTexto(e.target.value); setEstado('') }} onBlur={salvar} style={{ height: 40, width: 120, fontSize: 14 }} />
      {estado && <span className="pequeno">{estado}</span>}
    </div>
  )
}

export function Categorias() {
  const agora = new Date()
  const [cats, setCats] = useState<Categoria[]>([])
  const [lancs, setLancs] = useState<Lancamento[]>([])
  const [nome, setNome] = useState('')
  const [tipo, setTipo] = useState<'despesa' | 'receita'>('despesa')
  const [erro, setErro] = useState('')

  const carregar = useCallback(() => {
    Promise.all([listarCategorias(), lancamentosDoMes(agora.getFullYear(), agora.getMonth())])
      .then(([c, l]) => {
        setCats(c)
        setLancs(l)
      })
      .catch((e) => setErro(e.message))
    // eslint-disable-next-line
  }, [])
  useEffect(carregar, [carregar])

  const uso = useMemo(() => new Map(usoDosLimites(lancs, cats).map((u) => [u.categoria.id, u])), [lancs, cats])

  async function adicionar(e: FormEvent) {
    e.preventDefault()
    if (!nome.trim()) return
    try {
      await salvarCategoria({ nome: nome.trim(), tipo, cor: CORES[cats.length % CORES.length] })
      setNome('')
      carregar()
    } catch (e) {
      setErro((e as Error).message)
    }
  }

  async function excluir(c: Categoria) {
    if (!window.confirm(`Excluir a categoria "${c.nome}"? Os lançamentos dela ficam sem categoria.`)) return
    try {
      await excluirCategoria(c.id)
      carregar()
    } catch (e) {
      setErro((e as Error).message)
    }
  }

  const grupo = (t: 'despesa' | 'receita') => cats.filter((c) => c.tipo === t)

  return (
    <main className="pagina">
      <Voltar titulo="Categorias e limites" />
      <p className="rotulo" style={{ margin: 0 }}>
        Coloque um limite por mês nas categorias que quer controlar. O app avisa quando passar de 80% e de 100%.
      </p>
      {erro && <div className="erro">{erro}</div>}

      <section className="bloco">
        <h2 style={{ marginBottom: 4 }}>Gastos</h2>
        <div className="lista">
          {grupo('despesa').map((c) => {
            const u = uso.get(c.id)
            return (
              <div className="linha" key={c.id} style={{ flexWrap: 'wrap' }}>
                <span className="bolinha" style={{ background: c.cor ?? 'var(--suave)' }} />
                <div className="meio">
                  <span className="titulo">{c.nome}</span>
                  {u && (
                    <span className="pequeno" style={{ color: corDoUso(u.pct) }}>
                      {moeda(u.gasto)} de {moeda(Number(c.limite_mensal))} ({Math.round(u.pct)}%)
                    </span>
                  )}
                </div>
                <Limite c={c} onSalvo={carregar} />
                <button className="icone-btn sem-borda" aria-label={`Excluir ${c.nome}`} onClick={() => excluir(c)}><Icon nome="lixo" tamanho={18} /></button>
              </div>
            )
          })}
        </div>
      </section>

      <section className="bloco">
        <h2 style={{ marginBottom: 4 }}>Entradas</h2>
        <div className="lista">
          {grupo('receita').map((c) => (
            <div className="linha" key={c.id}>
              <span className="bolinha" style={{ background: c.cor ?? 'var(--suave)' }} />
              <div className="meio"><span className="titulo">{c.nome}</span></div>
              <button className="icone-btn sem-borda" aria-label={`Excluir ${c.nome}`} onClick={() => excluir(c)}><Icon nome="lixo" tamanho={18} /></button>
            </div>
          ))}
        </div>
      </section>

      <form className="bloco" onSubmit={adicionar} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <h2>Nova categoria</h2>
        <div className="segmentos" role="group" aria-label="Tipo">
          <button type="button" className={tipo === 'despesa' ? 'sel' : ''} aria-pressed={tipo === 'despesa'} onClick={() => setTipo('despesa')}>Gasto</button>
          <button type="button" className={tipo === 'receita' ? 'sel' : ''} aria-pressed={tipo === 'receita'} onClick={() => setTipo('receita')}>Entrada</button>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <input aria-label="Nome da categoria" placeholder="Ex.: Pets" value={nome} onChange={(e) => setNome(e.target.value)} />
          <button className="botao">Adicionar</button>
        </div>
      </form>
    </main>
  )
}
