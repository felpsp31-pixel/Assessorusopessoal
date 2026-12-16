import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { baixarLembretes } from '../lib/calendario'
import { listarContas, listarRecorrentes } from '../lib/data'
import { exportarLancamentos, exportarTudo } from '../lib/exportar'
import { supabase } from '../lib/supabase'
import { configTrava, desligarTrava, ligarDigital, ligarPin, temDigital } from '../lib/trava'

const ITENS = [
  { to: '/contas', nome: 'Contas e cartões', sub: 'Vencimento e situação das faturas' },
  { to: '/importar', nome: 'Importar fatura', sub: 'PDF do banco vira lançamentos' },
  { to: '/recorrentes', nome: 'Recorrentes', sub: 'Salário, assinaturas e contas fixas' },
  { to: '/investimentos', nome: 'Investimentos', sub: 'CDI e ações' },
  { to: '/metas', nome: 'Metas', sub: 'Juntar dinheiro e contagens' },
  { to: '/categorias', nome: 'Categorias e limites', sub: 'Aviso em 80% e 100%' },
  { to: '/pendencias', nome: 'Quem me deve', sub: 'Empréstimos e contas rachadas' },
]

function SecaoTrava() {
  const [ligada, setLigada] = useState(!!configTrava())
  const [digital, setDigital] = useState(false)
  const [pin, setPin] = useState('')
  const [pedindoPin, setPedindoPin] = useState(false)
  const [msg, setMsg] = useState('')

  useEffect(() => {
    temDigital().then(setDigital)
  }, [])

  async function comDigital() {
    setMsg('')
    try {
      const { data } = await supabase.auth.getUser()
      await ligarDigital(data.user?.email ?? 'eu')
      setLigada(true)
      setMsg('Pronto: o app vai pedir sua digital ou rosto ao abrir.')
    } catch {
      setMsg('Não consegui usar a digital deste aparelho. Use um PIN.')
      setPedindoPin(true)
    }
  }

  async function comPin(e: FormEvent) {
    e.preventDefault()
    if (pin.length < 4) return setMsg('Use pelo menos 4 números.')
    await ligarPin(pin)
    setLigada(true)
    setPedindoPin(false)
    setPin('')
    setMsg('Pronto: o app vai pedir o PIN ao abrir.')
  }

  return (
    <section className="bloco" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <h2>Trava ao abrir</h2>
      <p className="pequeno" style={{ margin: 0 }}>Pede digital, rosto ou PIN ao abrir o app e depois de 5 minutos fora. Vale só para este aparelho.</p>
      {ligada ? (
        <button className="botao sec" onClick={() => { desligarTrava(); setLigada(false); setMsg('Trava desligada.') }}>Desligar trava</button>
      ) : pedindoPin ? (
        <form onSubmit={comPin} style={{ display: 'flex', gap: 8 }}>
          <input aria-label="Novo PIN" type="password" inputMode="numeric" placeholder="4 a 8 números" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 8))} />
          <button className="botao">Salvar</button>
        </form>
      ) : (
        <div className="grade-2">
          {digital && <button className="botao" onClick={comDigital}>Usar digital</button>}
          <button className={`botao ${digital ? 'sec' : ''}`} onClick={() => setPedindoPin(true)}>Usar PIN</button>
        </div>
      )}
      {msg && <span className="pequeno">{msg}</span>}
    </section>
  )
}

export function Mais() {
  const [msg, setMsg] = useState('')
  const [ocupado, setOcupado] = useState(false)

  async function rodar(f: () => Promise<unknown>, ok: string) {
    setOcupado(true)
    setMsg('')
    try {
      await f()
      setMsg(ok)
    } catch (e) {
      setMsg(`Erro: ${(e as Error).message}`)
    } finally {
      setOcupado(false)
    }
  }

  async function lembretes() {
    const [contas, recs] = await Promise.all([listarContas(), listarRecorrentes()])
    const n = baixarLembretes(contas.filter((c) => c.tipo === 'cartao'), recs.filter((r) => r.ativo && r.tipo === 'despesa'))
    if (!n) throw new Error('Cadastre cartões ou contas fixas primeiro.')
    return n
  }

  return (
    <main className="pagina">
      <h1>Mais</h1>
      <section className="bloco">
        <div className="lista">
          {ITENS.map((i) => (
            <Link key={i.to} to={i.to} className="linha" style={{ color: 'var(--texto)' }}>
              <div className="meio">
                <span className="titulo">{i.nome}</span>
                <span className="pequeno">{i.sub}</span>
              </div>
              <span className="pequeno" aria-hidden="true">›</span>
            </Link>
          ))}
        </div>
      </section>

      <section className="bloco" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <h2>Lembretes de vencimento</h2>
        <p className="pequeno" style={{ margin: 0 }}>
          Baixa um arquivo para o calendário do celular com um aviso na véspera de cada fatura e conta fixa, todo mês. Abra o arquivo e toque em adicionar. Se mudar algo, baixe de novo.
        </p>
        <button className="botao sec" disabled={ocupado} onClick={() => rodar(lembretes, 'Arquivo baixado. Abra para adicionar ao calendário.')}>Adicionar ao calendário</button>
      </section>

      <SecaoTrava />

      <section className="bloco" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <h2>Seus dados</h2>
        <div className="grade-2">
          <button className="botao sec" disabled={ocupado} onClick={() => rodar(exportarLancamentos, 'Planilha baixada.')}>Planilha (CSV)</button>
          <button className="botao sec" disabled={ocupado} onClick={() => rodar(exportarTudo, 'Backup baixado.')}>Backup completo</button>
        </div>
      </section>

      {msg && <div className="dica">{msg}</div>}

      <button className="botao sec" onClick={() => supabase.auth.signOut()}>Sair</button>
    </main>
  )
}
