import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Voltar } from '../components/Voltar'
import { criarLancamentos, lancamentosDaFatura, listarCategorias, listarContas } from '../lib/data'
import { dataBR, diaMes, moeda, somarMeses } from '../lib/format'
import { lerFatura, type ItemFatura } from '../lib/ia'
import type { Categoria, Conta, Lancamento } from '../lib/types'

interface Linha extends ItemFatura {
  marcado: boolean
  repetido: boolean
}

const mesmoValor = (a: number, b: number) => Math.abs(Number(a) - Number(b)) < 0.005

export function Importar() {
  const navegar = useNavigate()
  const [cartoes, setCartoes] = useState<Conta[]>([])
  const [categorias, setCategorias] = useState<Categoria[]>([])
  const [contaId, setContaId] = useState('')
  const [vencimento, setVencimento] = useState('')
  const [total, setTotal] = useState<number | null>(null)
  const [linhas, setLinhas] = useState<Linha[]>([])
  const [existentes, setExistentes] = useState<Lancamento[]>([])
  const [lendo, setLendo] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState('')
  const [carregado, setCarregado] = useState(false)
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    Promise.all([listarContas(), listarCategorias()])
      .then(([c, cat]) => {
        const cs = c.filter((x) => x.tipo === 'cartao')
        setCartoes(cs)
        setCategorias(cat)
        if (cs[0]) setContaId(cs[0].id)
      })
      .catch((e) => setErro(e.message))
      .finally(() => setCarregado(true))
  }, [])

  // Lançamentos que já existem nesta fatura (para não duplicar)
  useEffect(() => {
    if (!contaId || !/^\d{4}-\d{2}-\d{2}$/.test(vencimento)) return
    lancamentosDaFatura(contaId, vencimento).then(setExistentes).catch(() => setExistentes([]))
  }, [contaId, vencimento])

  useEffect(() => {
    setLinhas((ls) =>
      ls.map((l) => {
        const repetido = existentes.some(
          (e) => mesmoValor(e.valor, l.valor) && e.parcela_num === l.parcela_num && e.parcela_total === l.parcela_total && (e.data === l.data || e.descricao.toLowerCase() === l.descricao.toLowerCase()),
        )
        return { ...l, repetido, marcado: repetido ? false : l.marcado }
      }),
    )
  }, [existentes])

  const conta = cartoes.find((c) => c.id === contaId)
  const despesas = categorias.filter((c) => c.tipo === 'despesa')
  const marcados = linhas.filter((l) => l.marcado)
  const somaMarcados = marcados.reduce((s, l) => s + (l.credito ? -l.valor : l.valor), 0)
  const futuras = marcados.reduce((s, l) => s + (l.parcela_total - l.parcela_num), 0)

  async function escolher(e: ChangeEvent<HTMLInputElement>) {
    const arquivo = e.target.files?.[0]
    e.target.value = ''
    if (!arquivo) return
    setErro('')
    setLinhas([])
    setLendo(true)
    try {
      const r = await lerFatura(arquivo, categorias)
      setVencimento(r.vencimento ?? '')
      setTotal(r.total ?? null)
      setExistentes([])
      setLinhas(r.itens.map((i) => ({ ...i, parcela_num: Math.max(1, i.parcela_num || 1), parcela_total: Math.max(1, i.parcela_total || 1), marcado: true, repetido: false })))
    } catch (err) {
      setErro(`Não consegui ler a fatura: ${(err as Error).message}`)
    } finally {
      setLendo(false)
    }
  }

  function alterar(i: number, mudanca: Partial<Linha>) {
    setLinhas((ls) => ls.map((l, j) => (j === i ? { ...l, ...mudanca } : l)))
  }

  async function importar() {
    if (!conta) return
    if (!/^\d{4}-\d{2}-\d{2}$/.test(vencimento)) return setErro('Informe a data de vencimento da fatura.')
    setSalvando(true)
    setErro('')
    const novos: Partial<Lancamento>[] = []
    for (const l of marcados) {
      const compraId = l.parcela_total > 1 ? crypto.randomUUID() : null
      // a parcela desta fatura e as que ainda faltam, uma por mês
      for (let p = l.parcela_num; p <= l.parcela_total; p++) {
        novos.push({
          descricao: l.descricao,
          valor: l.valor,
          tipo: l.credito ? 'receita' : 'despesa',
          data: l.data,
          conta_id: conta.id,
          categoria_id: l.credito ? null : l.categoria_id,
          fatura_vencimento: somarMeses(vencimento, p - l.parcela_num, conta.dia_vencimento ?? undefined),
          compra_id: compraId,
          parcela_num: p,
          parcela_total: l.parcela_total,
          origem: 'importado',
        })
      }
    }
    try {
      for (let i = 0; i < novos.length; i += 200) await criarLancamentos(novos.slice(i, i + 200))
      navegar('/financas')
    } catch (e) {
      setErro((e as Error).message)
      setSalvando(false)
    }
  }

  return (
    <main className="pagina">
      <Voltar titulo="Importar fatura" />
      {carregado && cartoes.length === 0 ? (
        <div className="dica">Cadastre o cartão primeiro. <Link to="/contas">Cadastrar</Link></div>
      ) : (
        <>
          <div className="bloco" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="campo">
              <label htmlFor="icartao">Cartão</label>
              <select id="icartao" value={contaId} onChange={(e) => setContaId(e.target.value)}>
                {cartoes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
              </select>
            </div>
            <button className="botao" onClick={() => input.current?.click()} disabled={lendo}>
              {lendo ? 'Lendo a fatura… (pode levar uns 30 s)' : linhas.length ? 'Escolher outra fatura' : 'Escolher PDF da fatura'}
            </button>
            <input ref={input} type="file" accept="application/pdf,image/*" hidden onChange={escolher} />
            <p className="pequeno" style={{ margin: 0 }}>Funciona com o PDF que o banco gera. Se o PDF tiver senha, tire a senha antes.</p>
          </div>

          {erro && <div className="erro" role="alert">{erro}</div>}

          {linhas.length > 0 && (
            <>
              <div className="bloco" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div className="campo">
                  <label htmlFor="ivenc">Vencimento desta fatura</label>
                  <input id="ivenc" type="date" value={vencimento} onChange={(e) => setVencimento(e.target.value)} />
                </div>
                <span className="pequeno">
                  {linhas.length} itens lidos{total ? ` · total da fatura ${moeda(total)}` : ''}. Desmarque o que não quiser importar.
                </span>
              </div>

              <section className="bloco">
                <div className="lista">
                  {linhas.map((l, i) => (
                    <div className="linha" key={i} style={{ alignItems: 'flex-start' }}>
                      <input type="checkbox" aria-label={`Importar ${l.descricao}`} checked={l.marcado} onChange={(e) => alterar(i, { marcado: e.target.checked })} style={{ width: 22, height: 22, marginTop: 2, accentColor: 'var(--limao)' }} />
                      <div className="meio">
                        <span className="titulo">{l.descricao}</span>
                        <span className="pequeno">
                          {diaMes(l.data)}
                          {l.parcela_total > 1 ? ` · ${l.parcela_num}/${l.parcela_total}` : ''}
                          {l.repetido ? ' · já lançado' : ''}
                        </span>
                        {!l.credito && (
                          <select aria-label="Categoria" value={l.categoria_id ?? ''} onChange={(e) => alterar(i, { categoria_id: e.target.value || null })} style={{ height: 36, fontSize: 13, marginTop: 4 }}>
                            <option value="">Sem categoria</option>
                            {despesas.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
                          </select>
                        )}
                      </div>
                      <span className={l.credito ? 'ok' : ''} style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>
                        {l.credito ? '+' : '−'}{moeda(l.valor)}
                      </span>
                    </div>
                  ))}
                </div>
              </section>

              <div className="dica">
                {marcados.length} itens · {moeda(somaMarcados)} na fatura de {vencimento ? dataBR(vencimento) : '?'}
                {futuras > 0 ? ` · mais ${futuras} parcelas futuras entram nos próximos meses` : ''}.
              </div>
              <button className="botao" onClick={importar} disabled={salvando || marcados.length === 0}>
                {salvando ? 'Importando…' : `Importar ${marcados.length} itens`}
              </button>
            </>
          )}
        </>
      )}
    </main>
  )
}
