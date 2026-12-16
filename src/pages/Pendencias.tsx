import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Icon } from '../components/Icon'
import { Voltar } from '../components/Voltar'
import { excluirPendencia, listarPendencias, salvarPendencia } from '../lib/data'
import { diaMes, hoje, lerValor, moeda } from '../lib/format'
import type { Pendencia } from '../lib/types'

export function Pendencias() {
  const [lista, setLista] = useState<Pendencia[]>([])
  const [sentido, setSentido] = useState<'me_deve' | 'eu_devo'>('me_deve')
  const [pessoa, setPessoa] = useState('')
  const [descricao, setDescricao] = useState('')
  const [valor, setValor] = useState('')
  const [verQuitados, setVerQuitados] = useState(false)
  const [erro, setErro] = useState('')

  const carregar = useCallback(() => {
    listarPendencias().then(setLista).catch((e) => setErro(e.message))
  }, [])
  useEffect(carregar, [carregar])

  async function adicionar(e: FormEvent) {
    e.preventDefault()
    const v = lerValor(valor)
    if (!pessoa.trim() || !(v > 0)) return setErro('Informe a pessoa e o valor.')
    try {
      await salvarPendencia({ pessoa: pessoa.trim(), descricao: descricao.trim() || null, valor: v, sentido })
      setPessoa('')
      setDescricao('')
      setValor('')
      setErro('')
      carregar()
    } catch (e) {
      setErro((e as Error).message)
    }
  }

  async function quitar(p: Pendencia) {
    await salvarPendencia({ quitado_em: p.quitado_em ? null : hoje() }, p.id).catch((e) => setErro(e.message))
    carregar()
  }

  async function excluir(p: Pendencia) {
    if (!window.confirm(`Apagar "${p.pessoa}"?`)) return
    await excluirPendencia(p.id).catch((e) => setErro(e.message))
    carregar()
  }

  const abertas = lista.filter((p) => !p.quitado_em)
  const meDevem = abertas.filter((p) => p.sentido === 'me_deve').reduce((s, p) => s + Number(p.valor), 0)
  const euDevo = abertas.filter((p) => p.sentido === 'eu_devo').reduce((s, p) => s + Number(p.valor), 0)
  const mostradas = verQuitados ? lista : abertas

  return (
    <main className="pagina">
      <Voltar titulo="Quem me deve" />
      <div className="grade-2">
        <div className="bloco"><div className="rotulo">Me devem</div><div className="numero ok">{moeda(meDevem)}</div></div>
        <div className="bloco"><div className="rotulo">Eu devo</div><div className="numero">{moeda(euDevo)}</div></div>
      </div>
      {erro && <div className="erro">{erro}</div>}

      <form className="bloco" onSubmit={adicionar} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="segmentos" role="group" aria-label="Sentido">
          <button type="button" className={sentido === 'me_deve' ? 'sel' : ''} aria-pressed={sentido === 'me_deve'} onClick={() => setSentido('me_deve')}>Me deve</button>
          <button type="button" className={sentido === 'eu_devo' ? 'sel' : ''} aria-pressed={sentido === 'eu_devo'} onClick={() => setSentido('eu_devo')}>Eu devo</button>
        </div>
        <div className="grade-2">
          <div className="campo">
            <label htmlFor="ppessoa">Pessoa</label>
            <input id="ppessoa" placeholder="Nome" value={pessoa} onChange={(e) => setPessoa(e.target.value)} />
          </div>
          <div className="campo">
            <label htmlFor="pvalor">Valor</label>
            <input id="pvalor" inputMode="decimal" placeholder="0,00" value={valor} onChange={(e) => setValor(e.target.value)} />
          </div>
        </div>
        <div className="campo">
          <label htmlFor="pdesc">Do que é (opcional)</label>
          <input id="pdesc" placeholder="Racha do churrasco" value={descricao} onChange={(e) => setDescricao(e.target.value)} />
        </div>
        <button className="botao">Adicionar</button>
      </form>

      <section className="bloco">
        <div className="cab" style={{ marginBottom: 4 }}>
          <h2>{verQuitados ? 'Todos' : 'Em aberto'}</h2>
          <button className="botao sec peq" onClick={() => setVerQuitados((v) => !v)}>{verQuitados ? 'Só em aberto' : 'Ver quitados'}</button>
        </div>
        <div className="lista">
          {mostradas.map((p) => (
            <div className="linha" key={p.id} style={{ opacity: p.quitado_em ? 0.55 : 1 }}>
              <div className="meio">
                <span className="titulo">{p.pessoa}</span>
                <span className="pequeno">
                  {p.sentido === 'me_deve' ? 'Me deve' : 'Eu devo'} · {diaMes(p.data)}
                  {p.descricao ? ` · ${p.descricao}` : ''}
                  {p.quitado_em ? ` · quitado em ${diaMes(p.quitado_em)}` : ''}
                </span>
              </div>
              <span className={p.sentido === 'me_deve' ? 'ok' : ''} style={{ fontWeight: 600 }}>{moeda(Number(p.valor))}</span>
              <button className="botao sec peq" onClick={() => quitar(p)}>{p.quitado_em ? 'Reabrir' : 'Quitado'}</button>
              <button className="icone-btn sem-borda" aria-label={`Apagar ${p.pessoa}`} onClick={() => excluir(p)}><Icon nome="lixo" tamanho={18} /></button>
            </div>
          ))}
          {mostradas.length === 0 && <div className="vazio">Ninguém devendo nada.</div>}
        </div>
      </section>
    </main>
  )
}
