import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { buscarCotacoes, excluirInvestimento, listarInvestimentos, salvarInvestimento, type Cotacoes } from '../lib/data'
import { hoje, lerValor, moeda } from '../lib/format'
import type { Investimento } from '../lib/types'

function Formulario({ onFim }: { onFim: () => void }) {
  const [tipo, setTipo] = useState<'cdi' | 'acao'>('cdi')
  const [nome, setNome] = useState('')
  const [valor, setValor] = useState('')
  const [pct, setPct] = useState('100')
  const [data, setData] = useState(hoje())
  const [ticker, setTicker] = useState('')
  const [qtd, setQtd] = useState('')
  const [pm, setPm] = useState('')
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)

  async function salvar(e: FormEvent) {
    e.preventDefault()
    setErro('')
    let dados: Partial<Investimento>
    if (tipo === 'cdi') {
      const v = lerValor(valor)
      if (!(v > 0) || !(lerValor(pct) > 0)) return setErro('Informe o valor aplicado e o % do CDI.')
      dados = { tipo, nome: nome.trim() || `CDB ${pct}% do CDI`, valor_aplicado: v, percentual_cdi: lerValor(pct), data_aplicacao: data }
    } else {
      const t = ticker.trim().toUpperCase()
      if (!t || !(lerValor(qtd) > 0) || !(lerValor(pm) > 0)) return setErro('Informe o código, a quantidade e o preço médio.')
      dados = { tipo, nome: nome.trim() || t, ticker: t, quantidade: lerValor(qtd), preco_medio: lerValor(pm) }
    }
    setSalvando(true)
    try {
      await salvarInvestimento(dados)
      onFim()
    } catch (e) {
      setErro((e as Error).message)
      setSalvando(false)
    }
  }

  return (
    <form className="bloco" onSubmit={salvar} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <h2>Novo investimento</h2>
      <div className="segmentos" role="group" aria-label="Tipo">
        <button type="button" className={tipo === 'cdi' ? 'sel' : ''} aria-pressed={tipo === 'cdi'} onClick={() => setTipo('cdi')}>Renda fixa (CDI)</button>
        <button type="button" className={tipo === 'acao' ? 'sel' : ''} aria-pressed={tipo === 'acao'} onClick={() => setTipo('acao')}>Ação / FII</button>
      </div>
      {tipo === 'cdi' ? (
        <>
          <div className="campo">
            <label htmlFor="inome">Nome (opcional)</label>
            <input id="inome" placeholder="CDB Inter" value={nome} onChange={(e) => setNome(e.target.value)} />
          </div>
          <div className="grade-2">
            <div className="campo">
              <label htmlFor="ival">Valor aplicado</label>
              <input id="ival" inputMode="decimal" placeholder="5.000,00" value={valor} onChange={(e) => setValor(e.target.value)} />
            </div>
            <div className="campo">
              <label htmlFor="ipct">% do CDI</label>
              <input id="ipct" inputMode="decimal" value={pct} onChange={(e) => setPct(e.target.value)} />
            </div>
          </div>
          <div className="campo">
            <label htmlFor="idata">Data da aplicação</label>
            <input id="idata" type="date" value={data} onChange={(e) => setData(e.target.value)} />
          </div>
        </>
      ) : (
        <>
          <div className="grade-2">
            <div className="campo">
              <label htmlFor="itk">Código</label>
              <input id="itk" placeholder="PETR4" autoCapitalize="characters" value={ticker} onChange={(e) => setTicker(e.target.value)} />
            </div>
            <div className="campo">
              <label htmlFor="iqtd">Quantidade</label>
              <input id="iqtd" inputMode="decimal" placeholder="20" value={qtd} onChange={(e) => setQtd(e.target.value)} />
            </div>
          </div>
          <div className="campo">
            <label htmlFor="ipm">Preço médio pago</label>
            <input id="ipm" inputMode="decimal" placeholder="36,40" value={pm} onChange={(e) => setPm(e.target.value)} />
          </div>
        </>
      )}
      {erro && <div className="erro">{erro}</div>}
      <div style={{ display: 'flex', gap: 8 }}>
        <button className="botao" style={{ flex: 1 }} disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar'}</button>
        <button type="button" className="botao sec" onClick={onFim}>Cancelar</button>
      </div>
    </form>
  )
}

export function Investimentos() {
  const [lista, setLista] = useState<Investimento[]>([])
  const [cot, setCot] = useState<Cotacoes | null>(null)
  const [novo, setNovo] = useState(false)
  const [carregado, setCarregado] = useState(false)
  const [erro, setErro] = useState('')
  const [avisoCot, setAvisoCot] = useState('')

  const carregar = useCallback(async () => {
    try {
      const l = await listarInvestimentos()
      setLista(l)
      setCarregado(true)
      if (l.length) {
        setAvisoCot('')
        setCot(await buscarCotacoes(l).catch((e) => (setAvisoCot(`Não atualizei os preços agora: ${e.message}`), null)))
      }
    } catch (e) {
      setErro((e as Error).message)
      setCarregado(true)
    }
  }, [])
  useEffect(() => {
    carregar()
  }, [carregar])

  async function excluir(i: Investimento) {
    if (!window.confirm(`Remover "${i.nome}"?`)) return
    try {
      await excluirInvestimento(i.id)
      carregar()
    } catch (e) {
      setErro((e as Error).message)
    }
  }

  const linhas = lista.map((i) => {
    if (i.tipo === 'cdi') {
      const aplicado = Number(i.valor_aplicado)
      const atual = cot?.cdi[i.id]?.valor_atual ?? null
      return { i, aplicado, atual, detalhe: `${Number(i.percentual_cdi)}% do CDI · desde ${i.data_aplicacao?.split('-').reverse().join('/')}` }
    }
    const qtd = Number(i.quantidade)
    const aplicado = qtd * Number(i.preco_medio)
    const preco = cot?.precos[i.ticker ?? ''] ?? null
    return {
      i,
      aplicado,
      atual: preco === null ? null : qtd * preco,
      detalhe: `${qtd} cotas · pagou ${moeda(Number(i.preco_medio))}${preco !== null ? ` · hoje ${moeda(preco)}` : ''}`,
    }
  })
  const totalAplicado = linhas.reduce((s, l) => s + l.aplicado, 0)
  const totalAtual = linhas.reduce((s, l) => s + (l.atual ?? l.aplicado), 0)
  const ganho = totalAtual - totalAplicado

  return (
    <main className="pagina">
      <div className="topo">
        <Link to="/financas" className="icone-btn sem-borda" aria-label="Voltar"><Icon nome="voltar" /></Link>
        <h1 style={{ flex: 1 }}>Investimentos</h1>
      </div>
      {erro && <div className="erro">{erro}</div>}

      <div className="bloco destaque" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <span className="rotulo">Total investido hoje</span>
        <span className="numero grande">{moeda(totalAtual)}</span>
        <span style={{ fontSize: 13 }}>
          Aplicado {moeda(totalAplicado)} · {ganho >= 0 ? 'ganho' : 'perda'} de {moeda(Math.abs(ganho))}
        </span>
      </div>
      {avisoCot && <div className="erro">{avisoCot}</div>}

      {novo ? (
        <Formulario onFim={() => { setNovo(false); carregar() }} />
      ) : (
        <button className="botao" onClick={() => setNovo(true)}><Icon nome="mais" tamanho={20} /> Adicionar investimento</button>
      )}

      <section className="bloco">
        <div className="lista">
          {linhas.map(({ i, aplicado, atual, detalhe }) => {
            const dif = atual === null ? null : atual - aplicado
            return (
              <div className="linha" key={i.id}>
                <div className="meio">
                  <span className="titulo">{i.nome}</span>
                  <span className="pequeno">{detalhe}</span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 2 }}>
                  <span style={{ fontWeight: 600 }}>{moeda(atual ?? aplicado)}</span>
                  {dif !== null && (
                    <span className={dif >= 0 ? 'ok' : 'ruim'} style={{ fontSize: 12 }}>
                      {dif >= 0 ? '+' : '−'}{moeda(Math.abs(dif))} ({((dif / aplicado) * 100).toFixed(1).replace('.', ',')}%)
                    </span>
                  )}
                </div>
                <button className="icone-btn sem-borda" aria-label={`Remover ${i.nome}`} onClick={() => excluir(i)}><Icon nome="lixo" tamanho={18} /></button>
              </div>
            )
          })}
          {carregado && lista.length === 0 && <div className="vazio">Nenhum investimento ainda.</div>}
        </div>
        {lista.some((i) => i.tipo === 'cdi') && (
          <p className="pequeno" style={{ margin: '8px 0 0' }}>Renda fixa: valor bruto, antes do imposto de renda.</p>
        )}
      </section>
    </main>
  )
}
