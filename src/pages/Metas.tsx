import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Icon } from '../components/Icon'
import { Voltar } from '../components/Voltar'
import { excluirMeta, listarMetas, salvarMeta } from '../lib/data'
import { atualizarAgendaDepois } from '../lib/google'
import { dataBR, hoje, lerValor, moeda } from '../lib/format'
import type { Meta } from '../lib/types'

/** Texto do ritmo: quanto falta e quanto por semana até o prazo. */
export function ritmo(m: Meta): string {
  const falta = Number(m.alvo) - Number(m.atual)
  if (falta <= 0) return 'Meta batida!'
  const fmt = (v: number) => (m.tipo === 'dinheiro' ? moeda(v) : String(Math.ceil(v)))
  if (!m.prazo) return `Faltam ${fmt(falta)}`
  const dias = Math.ceil((new Date(m.prazo + 'T00:00').getTime() - new Date(hoje() + 'T00:00').getTime()) / 86_400_000)
  if (dias <= 0) return `Prazo passou · faltaram ${fmt(falta)}`
  const semanas = Math.max(1, dias / 7)
  const porSemana = falta / semanas
  return `Faltam ${fmt(falta)} até ${dataBR(m.prazo)} · ${m.tipo === 'dinheiro' ? moeda(porSemana) : porSemana.toFixed(1).replace('.', ',')} por semana`
}

export function BarraMeta({ m }: { m: Meta }) {
  const pct = Math.min(100, (Number(m.atual) / Number(m.alvo)) * 100)
  return (
    <div style={{ height: 10, borderRadius: 5, background: 'var(--borda)' }}>
      <div style={{ width: `${pct}%`, height: '100%', borderRadius: 5, background: 'var(--limao)' }} />
    </div>
  )
}

function CartaoMeta({ m, onMudou }: { m: Meta; onMudou: () => void }) {
  const [valor, setValor] = useState('')
  const [erro, setErro] = useState('')

  async function somar(delta: number) {
    try {
      await salvarMeta({ atual: Math.max(0, Number(m.atual) + delta) }, m.id)
      setValor('')
      onMudou()
    } catch (e) {
      setErro((e as Error).message)
    }
  }

  async function excluir() {
    if (!window.confirm(`Excluir a meta "${m.nome}"?`)) return
    await excluirMeta(m.id).catch((e) => setErro(e.message))
    atualizarAgendaDepois()
    onMudou()
  }

  const atual = m.tipo === 'dinheiro' ? moeda(Number(m.atual)) : String(Number(m.atual))
  const alvo = m.tipo === 'dinheiro' ? moeda(Number(m.alvo)) : String(Number(m.alvo))

  return (
    <div className="bloco" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div className="cab">
        <h2>{m.nome}</h2>
        <button className="icone-btn sem-borda" aria-label={`Excluir ${m.nome}`} onClick={excluir}><Icon nome="lixo" tamanho={18} /></button>
      </div>
      <div className="cab">
        <span className="numero">{atual}</span>
        <span className="rotulo">de {alvo}</span>
      </div>
      <BarraMeta m={m} />
      <span className="pequeno">{ritmo(m)}</span>
      {m.tipo === 'contagem' ? (
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="botao" style={{ flex: 1 }} onClick={() => somar(1)}>+1 hoje</button>
          <button className="botao sec" onClick={() => somar(-1)} aria-label="Desfazer um">−1</button>
        </div>
      ) : (
        <div style={{ display: 'flex', gap: 8 }}>
          <input aria-label="Valor" inputMode="decimal" placeholder="0,00" value={valor} onChange={(e) => setValor(e.target.value)} />
          <button className="botao peq" style={{ height: 48 }} onClick={() => lerValor(valor) > 0 && somar(lerValor(valor))}>Guardar</button>
          <button className="botao sec peq" style={{ height: 48 }} onClick={() => lerValor(valor) > 0 && somar(-lerValor(valor))}>Tirar</button>
        </div>
      )}
      {erro && <div className="erro">{erro}</div>}
    </div>
  )
}

function NovaMeta({ onFim }: { onFim: () => void }) {
  const [tipo, setTipo] = useState<'dinheiro' | 'contagem'>('dinheiro')
  const [nome, setNome] = useState('')
  const [alvo, setAlvo] = useState('')
  const [prazo, setPrazo] = useState('')
  const [erro, setErro] = useState('')

  async function salvar(e: FormEvent) {
    e.preventDefault()
    const v = lerValor(alvo)
    if (!nome.trim() || !(v > 0)) return setErro('Informe o nome e o objetivo.')
    try {
      await salvarMeta({ nome: nome.trim(), tipo, area: tipo === 'dinheiro' ? 'financeiro' : 'pessoal', alvo: v, prazo: prazo || null })
      atualizarAgendaDepois()
      onFim()
    } catch (e) {
      setErro((e as Error).message)
    }
  }

  return (
    <form className="bloco" onSubmit={salvar} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <h2>Nova meta</h2>
      <div className="segmentos" role="group" aria-label="Tipo">
        <button type="button" className={tipo === 'dinheiro' ? 'sel' : ''} aria-pressed={tipo === 'dinheiro'} onClick={() => setTipo('dinheiro')}>Juntar dinheiro</button>
        <button type="button" className={tipo === 'contagem' ? 'sel' : ''} aria-pressed={tipo === 'contagem'} onClick={() => setTipo('contagem')}>Contagem</button>
      </div>
      <div className="campo">
        <label htmlFor="mnome">Nome</label>
        <input id="mnome" placeholder={tipo === 'dinheiro' ? 'Viagem' : 'Treinos em 2027'} value={nome} onChange={(e) => setNome(e.target.value)} />
      </div>
      <div className="grade-2">
        <div className="campo">
          <label htmlFor="malvo">{tipo === 'dinheiro' ? 'Quanto juntar' : 'Quantas vezes'}</label>
          <input id="malvo" inputMode="decimal" placeholder={tipo === 'dinheiro' ? '8.000' : '200'} value={alvo} onChange={(e) => setAlvo(e.target.value)} />
        </div>
        <div className="campo">
          <label htmlFor="mprazo">Prazo (opcional)</label>
          <input id="mprazo" type="date" value={prazo} onChange={(e) => setPrazo(e.target.value)} />
        </div>
      </div>
      {erro && <div className="erro">{erro}</div>}
      <div style={{ display: 'flex', gap: 8 }}>
        <button className="botao" style={{ flex: 1 }}>Salvar</button>
        <button type="button" className="botao sec" onClick={onFim}>Cancelar</button>
      </div>
    </form>
  )
}

export function Metas() {
  const [metas, setMetas] = useState<Meta[]>([])
  const [nova, setNova] = useState(false)
  const [carregado, setCarregado] = useState(false)
  const [erro, setErro] = useState('')

  const carregar = useCallback(() => {
    listarMetas().then(setMetas).catch((e) => setErro(e.message)).finally(() => setCarregado(true))
  }, [])
  useEffect(carregar, [carregar])

  return (
    <main className="pagina">
      <Voltar titulo="Metas" />
      {erro && <div className="erro">{erro}</div>}
      {nova ? (
        <NovaMeta onFim={() => { setNova(false); carregar() }} />
      ) : (
        <button className="botao" onClick={() => setNova(true)}><Icon nome="mais" tamanho={20} /> Nova meta</button>
      )}
      {metas.map((m) => <CartaoMeta key={m.id} m={m} onMudou={carregar} />)}
      {carregado && metas.length === 0 && !nova && <div className="vazio">Nenhuma meta ainda. Ex.: juntar R$ 8.000 para a viagem, ou 200 treinos no ano.</div>}
    </main>
  )
}
