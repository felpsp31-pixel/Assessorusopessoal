import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Icon } from '../components/Icon'
import { comecarGravacao, comprimirFoto, guardarRecibo, interpretar, type Interpretado } from '../lib/ia'
import { criarLancamentos, faturaDaCompra, listarCategorias, listarContas } from '../lib/data'
import { diaMes, hoje, lerValor, moeda } from '../lib/format'
import type { Categoria, Conta, Lancamento, TipoLancamento } from '../lib/types'

const TIPOS: { valor: TipoLancamento; nome: string }[] = [
  { valor: 'despesa', nome: 'Gasto' },
  { valor: 'receita', nome: 'Entrada' },
  { valor: 'transferencia', nome: 'Transferência' },
]

const MEMORIA = 'assessor:ultimo-lancamento'

function lembrar(): { conta?: string; categoria?: string } {
  try {
    return JSON.parse(localStorage.getItem(MEMORIA) ?? '{}')
  } catch {
    return {}
  }
}

/** Divide o total em parcelas; os centavos que sobram vão na primeira. */
function dividir(total: number, n: number): number[] {
  const centavos = Math.round(total * 100)
  const base = Math.floor(centavos / n)
  return Array.from({ length: n }, (_, i) => (base + (i === 0 ? centavos - base * n : 0)) / 100)
}

export function Lancar() {
  const navegar = useNavigate()
  const [busca] = useSearchParams()
  const atalho = busca.get('audio') ? 'audio' : busca.get('foto') ? 'foto' : null
  const memoria = useMemo(lembrar, [])
  const [contas, setContas] = useState<Conta[]>([])
  const [categorias, setCategorias] = useState<Categoria[]>([])
  const [tipo, setTipo] = useState<TipoLancamento>('despesa')
  const [valor, setValor] = useState('')
  const [descricao, setDescricao] = useState('')
  const [data, setData] = useState(hoje())
  const [contaId, setContaId] = useState('')
  const [destinoId, setDestinoId] = useState('')
  const [categoriaId, setCategoriaId] = useState('')
  const [parcelas, setParcelas] = useState('1')
  const [reembolsavel, setReembolsavel] = useState(false)
  const [fatura, setFatura] = useState<string | null>(null)
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [carregado, setCarregado] = useState(false)
  const [origem, setOrigem] = useState<'manual' | 'audio' | 'foto'>('manual')
  const [recibo, setRecibo] = useState<Blob | null>(null)
  const [gravando, setGravando] = useState(false)
  const [lendo, setLendo] = useState(false)
  const [leitura, setLeitura] = useState<Interpretado | null>(null)
  const gravacao = useRef<Awaited<ReturnType<typeof comecarGravacao>> | null>(null)
  const inputFoto = useRef<HTMLInputElement>(null)

  useEffect(() => () => gravacao.current?.cancelar(), [])

  // Atalho "Lançar por áudio": começa a gravar assim que contas e categorias carregam
  const atalhoUsado = useRef(false)
  useEffect(() => {
    if (atalho !== 'audio' || !carregado || atalhoUsado.current || contas.length === 0) return
    atalhoUsado.current = true
    alternarGravacao()
    // eslint-disable-next-line
  }, [atalho, carregado, contas.length])

  useEffect(() => {
    Promise.all([listarContas(), listarCategorias()])
      .then(([c, cat]) => {
        setContas(c)
        setCategorias(cat)
        const conta = c.find((x) => x.id === memoria.conta) ?? c[0]
        if (conta) setContaId(conta.id)
        if (cat.some((x) => x.id === memoria.categoria)) setCategoriaId(memoria.categoria!)
      })
      .catch((e) => setErro(e.message))
      .finally(() => setCarregado(true))
  }, [memoria])

  const conta = contas.find((c) => c.id === contaId)
  const ehCartao = conta?.tipo === 'cartao'
  const nParcelas = tipo === 'despesa' && ehCartao ? Math.max(1, Math.min(48, Number(parcelas) || 1)) : 1
  const total = lerValor(valor)
  const cats = categorias.filter((c) => c.tipo === (tipo === 'receita' ? 'receita' : 'despesa'))

  // Em qual fatura a compra cai
  useEffect(() => {
    setFatura(null)
    if (!ehCartao || tipo === 'transferencia' || !data) return
    let vivo = true
    faturaDaCompra(contaId, data).then((f) => vivo && setFatura(f)).catch(() => {})
    return () => {
      vivo = false
    }
  }, [contaId, data, ehCartao, tipo])

  function aplicar(r: Interpretado) {
    setTipo(r.tipo)
    setValor(r.valor_total ? r.valor_total.toFixed(2).replace('.', ',') : '')
    setDescricao(r.descricao ?? '')
    if (/^\d{4}-\d{2}-\d{2}$/.test(r.data)) setData(r.data)
    setParcelas(String(Math.max(1, r.parcelas || 1)))
    if (r.conta_id && contas.some((c) => c.id === r.conta_id)) setContaId(r.conta_id)
    if (r.conta_destino_id && contas.some((c) => c.id === r.conta_destino_id)) setDestinoId(r.conta_destino_id)
    setCategoriaId(r.categoria_id && categorias.some((c) => c.id === r.categoria_id) ? r.categoria_id : '')
    setLeitura(r)
  }

  async function ler(tipoArquivo: 'audio' | 'foto', arquivo: Blob) {
    setErro('')
    setLendo(true)
    try {
      aplicar(await interpretar(tipoArquivo, arquivo, contas, categorias))
      setOrigem(tipoArquivo)
    } catch (e) {
      setErro(`Não consegui entender: ${(e as Error).message}`)
    } finally {
      setLendo(false)
    }
  }

  async function alternarGravacao() {
    setErro('')
    if (gravacao.current) {
      const g = gravacao.current
      gravacao.current = null
      setGravando(false)
      const audio = await g.parar()
      setRecibo(null)
      await ler('audio', audio)
      return
    }
    try {
      gravacao.current = await comecarGravacao()
      setGravando(true)
    } catch {
      setErro('Não consegui usar o microfone. Libere o acesso nas permissões do navegador.')
    }
  }

  async function escolherFoto(e: ChangeEvent<HTMLInputElement>) {
    const arquivo = e.target.files?.[0]
    e.target.value = ''
    if (!arquivo) return
    try {
      const foto = await comprimirFoto(arquivo)
      setRecibo(foto)
      await ler('foto', foto)
    } catch (err) {
      setErro((err as Error).message)
    }
  }

  async function salvar(e: FormEvent) {
    e.preventDefault()
    setErro('')
    if (!(total > 0)) return setErro('Informe um valor maior que zero.')
    if (!contaId) return setErro('Escolha a conta.')
    if (tipo === 'transferencia' && (!destinoId || destinoId === contaId)) return setErro('Escolha a conta de destino.')

    setSalvando(true)
    const reciboPath = origem === 'foto' && recibo ? await guardarRecibo(recibo) : null
    const compraId = nParcelas > 1 ? crypto.randomUUID() : null
    const linhas: Partial<Lancamento>[] = dividir(total, nParcelas).map((v, i) => ({
      descricao: descricao.trim() || (tipo === 'transferencia' ? 'Transferência' : cats.find((c) => c.id === categoriaId)?.nome ?? 'Lançamento'),
      valor: v,
      tipo,
      data,
      conta_id: contaId,
      conta_destino_id: tipo === 'transferencia' ? destinoId : null,
      categoria_id: tipo === 'transferencia' ? null : categoriaId || null,
      compra_id: compraId,
      parcela_num: i + 1,
      parcela_total: nParcelas,
      reembolsavel: tipo === 'despesa' && reembolsavel,
      origem,
      recibo_path: reciboPath,
    }))

    try {
      await criarLancamentos(linhas)
      localStorage.setItem(MEMORIA, JSON.stringify({ conta: contaId, categoria: categoriaId }))
      navegar('/')
    } catch (e) {
      setErro((e as Error).message)
      setSalvando(false)
    }
  }

  if (carregado && contas.length === 0) {
    return (
      <main className="pagina">
        <h1>Novo lançamento</h1>
        <div className="dica">
          Antes, cadastre pelo menos uma conta ou cartão. <Link to="/contas">Cadastrar</Link>
        </div>
      </main>
    )
  }

  return (
    <main className="pagina">
      <h1>Novo lançamento</h1>
      <div className="grade-2">
        <button type="button" className={`botao ${gravando ? '' : 'sec'}`} onClick={alternarGravacao} disabled={lendo}>
          <Icon nome={gravando ? 'parar' : 'mic'} tamanho={20} />
          {gravando ? 'Parar e enviar' : 'Falar'}
        </button>
        <button type="button" className={`botao ${atalho === 'foto' && !leitura ? '' : 'sec'}`} onClick={() => inputFoto.current?.click()} disabled={lendo || gravando}>
          <Icon nome="camera" tamanho={20} />
          Foto do recibo
        </button>
        <input ref={inputFoto} type="file" accept="image/*" capture="environment" hidden onChange={escolherFoto} />
      </div>
      {gravando && <div className="dica">Gravando… fale algo como "tênis 600 em 6x no Inter" e toque em Parar.</div>}
      {lendo && <div className="dica">Lendo {recibo ? 'o recibo' : 'o áudio'}…</div>}
      {leitura && !lendo && (
        <div className="dica" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span>Preenchi abaixo. Confira e toque em Lançar.</span>
          {leitura.transcricao && <span className="pequeno">Você disse: "{leitura.transcricao}"</span>}
          {leitura.duvida && <span className="aviso" style={{ fontSize: 13 }}>{leitura.duvida}</span>}
        </div>
      )}
      <form onSubmit={salvar} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div className="segmentos" role="group" aria-label="Tipo de lançamento">
          {TIPOS.map((t) => (
            <button type="button" key={t.valor} className={tipo === t.valor ? 'sel' : ''} aria-pressed={tipo === t.valor} onClick={() => setTipo(t.valor)}>
              {t.nome}
            </button>
          ))}
        </div>
        {tipo === 'transferencia' && (
          <p className="pequeno" style={{ margin: 0 }}>
            Use para pagar a fatura (da conta para o cartão) ou mover dinheiro entre contas suas. Não conta como gasto.
          </p>
        )}

        <div className="campo">
          <label htmlFor="valor">Valor{nParcelas > 1 ? ' total' : ''}</label>
          <input id="valor" className="valor" inputMode="decimal" placeholder="0,00" autoFocus value={valor} onChange={(e) => setValor(e.target.value)} />
        </div>

        <div className="campo">
          <label htmlFor="desc">Descrição</label>
          <input id="desc" placeholder={tipo === 'receita' ? 'Salário' : 'Almoço'} value={descricao} onChange={(e) => setDescricao(e.target.value)} />
        </div>

        <div className="grade-2">
          <div className="campo">
            <label htmlFor="conta">{tipo === 'transferencia' ? 'De' : 'Conta'}</label>
            <select id="conta" value={contaId} onChange={(e) => setContaId(e.target.value)}>
              {contas.map((c) => (
                <option key={c.id} value={c.id}>{c.nome}</option>
              ))}
            </select>
          </div>
          {tipo === 'transferencia' ? (
            <div className="campo">
              <label htmlFor="destino">Para</label>
              <select id="destino" value={destinoId} onChange={(e) => setDestinoId(e.target.value)}>
                <option value="">Escolha</option>
                {contas.filter((c) => c.id !== contaId).map((c) => (
                  <option key={c.id} value={c.id}>{c.nome}</option>
                ))}
              </select>
            </div>
          ) : (
            <div className="campo">
              <label htmlFor="cat">Categoria</label>
              <select id="cat" value={categoriaId} onChange={(e) => setCategoriaId(e.target.value)}>
                <option value="">Sem categoria</option>
                {cats.map((c) => (
                  <option key={c.id} value={c.id}>{c.nome}</option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="grade-2">
          <div className="campo">
            <label htmlFor="data">Data</label>
            <input id="data" type="date" required value={data} onChange={(e) => setData(e.target.value)} />
          </div>
          {tipo === 'despesa' && ehCartao && (
            <div className="campo">
              <label htmlFor="parc">Parcelas</label>
              <input id="parc" type="number" inputMode="numeric" min={1} max={48} value={parcelas} onChange={(e) => setParcelas(e.target.value)} />
            </div>
          )}
        </div>

        {fatura && (
          <div className="dica">
            {nParcelas > 1 && total > 0 ? `${nParcelas}x de ${moeda(dividir(total, nParcelas)[1])}, ` : ''}
            {nParcelas > 1 ? 'a 1ª cai' : 'Cai'} na fatura que vence em {diaMes(fatura)}.
          </div>
        )}

        {tipo === 'despesa' && (
          <label className="check">
            <input type="checkbox" checked={reembolsavel} onChange={(e) => setReembolsavel(e.target.checked)} />
            A empresa vai me reembolsar
          </label>
        )}

        {erro && <div className="erro" role="alert">{erro}</div>}
        <button className="botao" disabled={salvando}>{salvando ? 'Salvando…' : 'Lançar'}</button>
      </form>
    </main>
  )
}
