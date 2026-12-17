import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { CartaoFatura } from '../components/Fatura'
import { Icon } from '../components/Icon'
import { arquivarConta, atualizarConta, criarConta, listarContas } from '../lib/data'
import { atualizarAgendaDepois } from '../lib/google'
import { supabase } from '../lib/supabase'
import type { Conta, TipoConta } from '../lib/types'

const CORES = ['#FF9A3D', '#5AB0FF', '#B388FF', '#3DD6C4', '#FF6B8B', '#E8C547', '#7BE495', '#9AA39D']
const TIPOS: { valor: TipoConta; nome: string }[] = [
  { valor: 'cartao', nome: 'Cartão' },
  { valor: 'corrente', nome: 'Conta' },
  { valor: 'carteira', nome: 'Dinheiro' },
]

function Formulario({ conta, onFim }: { conta?: Conta; onFim: () => void }) {
  const [nome, setNome] = useState(conta?.nome ?? '')
  const [tipo, setTipo] = useState<TipoConta>(conta?.tipo ?? 'cartao')
  const [venc, setVenc] = useState(String(conta?.dia_vencimento ?? ''))
  const [antes, setAntes] = useState(String(conta?.dias_fechamento_antes ?? 7))
  const [cor, setCor] = useState(conta?.cor ?? CORES[0])
  const [erro, setErro] = useState('')
  const [salvando, setSalvando] = useState(false)

  async function salvar(e: FormEvent) {
    e.preventDefault()
    setErro('')
    const dados: Partial<Conta> = {
      nome: nome.trim(),
      tipo,
      cor,
      dia_vencimento: tipo === 'cartao' ? Number(venc) : null,
      dias_fechamento_antes: tipo === 'cartao' ? Number(antes) : 7,
    }
    if (tipo === 'cartao' && !(Number(venc) >= 1 && Number(venc) <= 31)) {
      setErro('Informe o dia do vencimento (1 a 31).')
      return
    }
    setSalvando(true)
    try {
      if (conta) await atualizarConta(conta.id, dados)
      else await criarConta(dados)
      atualizarAgendaDepois()
      onFim()
    } catch (e) {
      setErro((e as Error).message)
      setSalvando(false)
    }
  }

  return (
    <form className="bloco" onSubmit={salvar} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <h2>{conta ? `Editar ${conta.nome}` : 'Nova conta ou cartão'}</h2>
      {!conta && (
        <div className="segmentos" role="group" aria-label="Tipo">
          {TIPOS.map((t) => (
            <button type="button" key={t.valor} className={tipo === t.valor ? 'sel' : ''} aria-pressed={tipo === t.valor} onClick={() => setTipo(t.valor)}>
              {t.nome}
            </button>
          ))}
        </div>
      )}
      <div className="campo">
        <label htmlFor="nome">Nome</label>
        <input id="nome" required placeholder={tipo === 'cartao' ? 'Cartão Inter' : 'Conta Inter'} value={nome} onChange={(e) => setNome(e.target.value)} />
      </div>
      {tipo === 'cartao' && (
        <div className="grade-2">
          <div className="campo">
            <label htmlFor="venc">Dia do vencimento</label>
            <input id="venc" type="number" inputMode="numeric" min={1} max={31} required value={venc} onChange={(e) => setVenc(e.target.value)} />
          </div>
          <div className="campo">
            <label htmlFor="antes">Fecha quantos dias antes</label>
            <input id="antes" type="number" inputMode="numeric" min={1} max={25} required value={antes} onChange={(e) => setAntes(e.target.value)} />
          </div>
        </div>
      )}
      {tipo === 'cartao' && (
        <p className="pequeno" style={{ margin: 0 }}>
          Se não souber, deixe 7. Dá pra ajustar quando a primeira fatura fechar.
        </p>
      )}
      <div className="campo">
        <span className="rotulo">Cor</span>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {CORES.map((c) => (
            <button
              type="button"
              key={c}
              aria-label={`Cor ${c}`}
              aria-pressed={cor === c}
              onClick={() => setCor(c)}
              style={{ width: 36, height: 36, borderRadius: 12, background: c, border: cor === c ? '3px solid var(--texto)' : '3px solid transparent' }}
            />
          ))}
        </div>
      </div>
      {erro && <div className="erro">{erro}</div>}
      <div style={{ display: 'flex', gap: 8 }}>
        <button className="botao" style={{ flex: 1 }} disabled={salvando}>
          {salvando ? 'Salvando…' : 'Salvar'}
        </button>
        <button type="button" className="botao sec" onClick={onFim}>
          Cancelar
        </button>
      </div>
    </form>
  )
}

export function Contas() {
  const [contas, setContas] = useState<Conta[]>([])
  const [editando, setEditando] = useState<Conta | 'nova' | null>(null)
  const [versao, setVersao] = useState(0)
  const [erro, setErro] = useState('')

  const carregar = useCallback(() => {
    listarContas()
      .then((c) => {
        setContas(c)
        if (c.length === 0) setEditando('nova')
      })
      .catch((e) => setErro(e.message))
  }, [])

  useEffect(carregar, [carregar])

  function terminar() {
    setEditando(null)
    setVersao((v) => v + 1)
    carregar()
  }

  async function arquivar(c: Conta) {
    if (!window.confirm(`Remover "${c.nome}"? Os lançamentos dela continuam salvos.`)) return
    try {
      await arquivarConta(c.id)
      atualizarAgendaDepois()
      carregar()
    } catch (e) {
      setErro((e as Error).message)
    }
  }

  const cartoes = contas.filter((c) => c.tipo === 'cartao')
  const outras = contas.filter((c) => c.tipo !== 'cartao')

  return (
    <main className="pagina">
      <div className="topo">
        <h1>Contas</h1>
        <button className="icone-btn" aria-label="Sair" title="Sair" onClick={() => supabase.auth.signOut()}>
          <Icon nome="sair" tamanho={20} />
        </button>
      </div>

      {erro && <div className="erro">{erro}</div>}

      {editando ? (
        <Formulario conta={editando === 'nova' ? undefined : editando} onFim={terminar} />
      ) : (
        <button className="botao" onClick={() => setEditando('nova')}>
          <Icon nome="mais" tamanho={20} /> Adicionar conta ou cartão
        </button>
      )}

      {cartoes.length > 0 && (
        <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <h2>Cartões</h2>
          {cartoes.map((c) => (
            <div key={c.id} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <CartaoFatura conta={c} versao={versao} />
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <span className="pequeno" style={{ flex: 1 }}>
                  Vence dia {c.dia_vencimento} · fecha {c.dias_fechamento_antes} dias antes
                </span>
                <button className="botao sec peq" onClick={() => setEditando(c)}>Editar</button>
                <button className="icone-btn sem-borda" aria-label={`Remover ${c.nome}`} onClick={() => arquivar(c)}>
                  <Icon nome="lixo" tamanho={18} />
                </button>
              </div>
            </div>
          ))}
        </section>
      )}

      {outras.length > 0 && (
        <section className="bloco">
          <h2 style={{ marginBottom: 4 }}>Contas</h2>
          <div className="lista">
            {outras.map((c) => (
              <div className="linha" key={c.id}>
                <span className="bolinha" style={{ background: c.cor ?? 'var(--suave)' }} />
                <div className="meio">
                  <span className="titulo">{c.nome}</span>
                  <span className="pequeno">{c.tipo === 'carteira' ? 'Dinheiro' : 'Conta'}</span>
                </div>
                <button className="botao sec peq" onClick={() => setEditando(c)}>Editar</button>
                <button className="icone-btn sem-borda" aria-label={`Remover ${c.nome}`} onClick={() => arquivar(c)}>
                  <Icon nome="lixo" tamanho={18} />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </main>
  )
}
