import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { excluirRecorrente, gerarRecorrentes, listarCategorias, listarContas, listarRecorrentes, salvarRecorrente } from '../lib/data'
import { lerValor, moeda } from '../lib/format'
import type { Categoria, Conta, Recorrente } from '../lib/types'

function Formulario({ r, contas, categorias, onFim }: { r?: Recorrente; contas: Conta[]; categorias: Categoria[]; onFim: () => void }) {
  const [tipo, setTipo] = useState<'despesa' | 'receita'>(r?.tipo ?? 'receita')
  const [descricao, setDescricao] = useState(r?.descricao ?? '')
  const [valor, setValor] = useState(r ? Number(r.valor).toFixed(2).replace('.', ',') : '')
  const [dia, setDia] = useState(String(r?.dia_do_mes ?? ''))
  const [contaId, setContaId] = useState(r?.conta_id ?? contas[0]?.id ?? '')
  const [categoriaId, setCategoriaId] = useState(r?.categoria_id ?? '')
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)
  const cats = categorias.filter((c) => c.tipo === tipo)

  async function salvar(e: FormEvent) {
    e.preventDefault()
    const v = lerValor(valor)
    if (!(v > 0)) return setErro('Informe o valor.')
    if (!(Number(dia) >= 1 && Number(dia) <= 31)) return setErro('Informe o dia do mês (1 a 31).')
    setSalvando(true)
    try {
      await salvarRecorrente(
        { tipo, descricao: descricao.trim(), valor: v, dia_do_mes: Number(dia), conta_id: contaId, categoria_id: categoriaId || null },
        r?.id,
      )
      await gerarRecorrentes()
      onFim()
    } catch (e) {
      setErro((e as Error).message)
      setSalvando(false)
    }
  }

  return (
    <form className="bloco" onSubmit={salvar} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <h2>{r ? `Editar ${r.descricao}` : 'Nova recorrente'}</h2>
      <div className="segmentos" role="group" aria-label="Tipo">
        <button type="button" className={tipo === 'receita' ? 'sel' : ''} aria-pressed={tipo === 'receita'} onClick={() => setTipo('receita')}>Entrada</button>
        <button type="button" className={tipo === 'despesa' ? 'sel' : ''} aria-pressed={tipo === 'despesa'} onClick={() => setTipo('despesa')}>Gasto</button>
      </div>
      <div className="campo">
        <label htmlFor="rdesc">Descrição</label>
        <input id="rdesc" required placeholder={tipo === 'receita' ? 'Salário' : 'Spotify'} value={descricao} onChange={(e) => setDescricao(e.target.value)} />
      </div>
      <div className="grade-2">
        <div className="campo">
          <label htmlFor="rval">Valor</label>
          <input id="rval" inputMode="decimal" placeholder="0,00" value={valor} onChange={(e) => setValor(e.target.value)} />
        </div>
        <div className="campo">
          <label htmlFor="rdia">Todo dia</label>
          <input id="rdia" type="number" inputMode="numeric" min={1} max={31} value={dia} onChange={(e) => setDia(e.target.value)} />
        </div>
      </div>
      <div className="grade-2">
        <div className="campo">
          <label htmlFor="rconta">Conta</label>
          <select id="rconta" value={contaId} onChange={(e) => setContaId(e.target.value)}>
            {contas.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
          </select>
        </div>
        <div className="campo">
          <label htmlFor="rcat">Categoria</label>
          <select id="rcat" value={categoriaId} onChange={(e) => setCategoriaId(e.target.value)}>
            <option value="">Sem categoria</option>
            {cats.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
          </select>
        </div>
      </div>
      <p className="pequeno" style={{ margin: 0 }}>Todo mês o app lança sozinho, no dia escolhido. Mudanças valem dos próximos meses em diante.</p>
      {erro && <div className="erro">{erro}</div>}
      <div style={{ display: 'flex', gap: 8 }}>
        <button className="botao" style={{ flex: 1 }} disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar'}</button>
        <button type="button" className="botao sec" onClick={onFim}>Cancelar</button>
      </div>
    </form>
  )
}

export function Recorrentes() {
  const [lista, setLista] = useState<Recorrente[]>([])
  const [contas, setContas] = useState<Conta[]>([])
  const [categorias, setCategorias] = useState<Categoria[]>([])
  const [editando, setEditando] = useState<Recorrente | 'nova' | null>(null)
  const [carregado, setCarregado] = useState(false)
  const [erro, setErro] = useState('')

  const carregar = useCallback(() => {
    Promise.all([listarRecorrentes(), listarContas(), listarCategorias()])
      .then(([r, c, cat]) => {
        setLista(r)
        setContas(c)
        setCategorias(cat)
      })
      .catch((e) => setErro(e.message))
      .finally(() => setCarregado(true))
  }, [])
  useEffect(carregar, [carregar])

  const nomeConta = useMemo(() => new Map(contas.map((c) => [c.id, c.nome])), [contas])

  async function excluir(r: Recorrente) {
    if (!window.confirm(`Parar de lançar "${r.descricao}"? O que já foi lançado continua.`)) return
    try {
      await excluirRecorrente(r.id)
      carregar()
    } catch (e) {
      setErro((e as Error).message)
    }
  }

  const entradas = lista.filter((r) => r.tipo === 'receita').reduce((s, r) => s + Number(r.valor), 0)
  const saidas = lista.filter((r) => r.tipo === 'despesa').reduce((s, r) => s + Number(r.valor), 0)

  return (
    <main className="pagina">
      <div className="topo">
        <Link to="/financas" className="icone-btn sem-borda" aria-label="Voltar"><Icon nome="voltar" /></Link>
        <h1 style={{ flex: 1 }}>Recorrentes</h1>
      </div>
      {erro && <div className="erro">{erro}</div>}

      <div className="grade-2">
        <div className="bloco"><div className="rotulo">Entra todo mês</div><div className="numero ok">{moeda(entradas)}</div></div>
        <div className="bloco"><div className="rotulo">Sai todo mês</div><div className="numero">{moeda(saidas)}</div><div className="pequeno">{moeda(saidas * 12)} por ano</div></div>
      </div>

      {carregado && contas.length === 0 ? (
        <div className="dica">Cadastre uma conta primeiro. <Link to="/contas">Cadastrar</Link></div>
      ) : editando ? (
        <Formulario r={editando === 'nova' ? undefined : editando} contas={contas} categorias={categorias} onFim={() => { setEditando(null); carregar() }} />
      ) : (
        <button className="botao" onClick={() => setEditando('nova')}><Icon nome="mais" tamanho={20} /> Adicionar recorrente</button>
      )}

      <section className="bloco">
        <div className="lista">
          {lista.map((r) => (
            <div className="linha" key={r.id}>
              <div className="meio">
                <span className="titulo">{r.descricao}</span>
                <span className="pequeno">Todo dia {r.dia_do_mes} · {nomeConta.get(r.conta_id) ?? ''}</span>
              </div>
              <span className={r.tipo === 'receita' ? 'ok' : ''} style={{ fontWeight: 600 }}>{r.tipo === 'receita' ? '+' : '−'}{moeda(Number(r.valor))}</span>
              <button className="botao sec peq" onClick={() => setEditando(r)}>Editar</button>
              <button className="icone-btn sem-borda" aria-label={`Excluir ${r.descricao}`} onClick={() => excluir(r)}><Icon nome="lixo" tamanho={18} /></button>
            </div>
          ))}
          {carregado && lista.length === 0 && <div className="vazio">Nada ainda. Comece pelo salário.</div>}
        </div>
      </section>
    </main>
  )
}
