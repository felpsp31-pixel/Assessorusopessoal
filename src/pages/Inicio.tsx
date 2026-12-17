import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { CartaoFatura } from '../components/Fatura'
import { Icon } from '../components/Icon'
import { LinhaLancamento } from '../components/LinhaLancamento'
import {
  gastoPorCategoria,
  lancamentosDoMes,
  listarCategorias,
  listarContas,
  listarMetas,
  listarPendencias,
  listarRecorrentes,
  resumir,
  statusFatura,
  ultimosLancamentos,
  usoDosLimites,
} from '../lib/data'
import { hoje, moeda, nomeMes, ocultarValores, valoresOcultos } from '../lib/format'
import type { Categoria, Conta, Lancamento, Meta, Pendencia, Recorrente } from '../lib/types'
import { BarraMeta, ritmo } from './Metas'
import { proximosEventos, type EventoAgenda } from '../lib/google'

const NOME = 'Felipe'

function saudacao() {
  const h = new Date().getHours()
  return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'
}

interface Aviso {
  texto: string
  nivel: 'aviso' | 'ruim'
  link: string
}

/** Dias até o próximo dia D do mês (0 = hoje). */
function diasAte(dia: number): number {
  const h = new Date()
  const zero = new Date(h.getFullYear(), h.getMonth(), h.getDate())
  const ultimo = (a: number, m: number) => new Date(a, m + 1, 0).getDate()
  let alvo = new Date(h.getFullYear(), h.getMonth(), Math.min(dia, ultimo(h.getFullYear(), h.getMonth())))
  if (alvo < zero) alvo = new Date(h.getFullYear(), h.getMonth() + 1, Math.min(dia, ultimo(h.getFullYear(), h.getMonth() + 1)))
  return Math.round((alvo.getTime() - zero.getTime()) / 86_400_000)
}

/** "Hoje 14:00", "Amanhã", "Sex 09:30" */
function quandoEvento(e: EventoAgenda): string {
  const ini = e.dia_inteiro ? new Date(e.inicio + 'T12:00') : new Date(e.inicio)
  const zero = new Date()
  zero.setHours(0, 0, 0, 0)
  const dias = Math.floor((new Date(ini.getFullYear(), ini.getMonth(), ini.getDate()).getTime() - zero.getTime()) / 86_400_000)
  const dia = dias <= 0 ? 'Hoje' : dias === 1 ? 'Amanhã' : ini.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '')
  return e.dia_inteiro ? dia : `${dia} ${ini.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`
}

const quando = (d: number) => (d === 0 ? 'hoje' : d === 1 ? 'amanhã' : `em ${d} dias`)

export function Inicio() {
  const agora = new Date()
  const [oculto, setOculto] = useState(valoresOcultos())
  const [contas, setContas] = useState<Conta[]>([])
  const [categorias, setCategorias] = useState<Categoria[]>([])
  const [doMes, setDoMes] = useState<Lancamento[]>([])
  const [mesPassado, setMesPassado] = useState<Lancamento[] | null>(null)
  const [ultimos, setUltimos] = useState<Lancamento[]>([])
  const [metas, setMetas] = useState<Meta[]>([])
  const [pendencias, setPendencias] = useState<Pendencia[]>([])
  const [recorrentes, setRecorrentes] = useState<Recorrente[]>([])
  const [avisosFatura, setAvisosFatura] = useState<Aviso[]>([])
  const [carregado, setCarregado] = useState(false)
  const [agenda, setAgenda] = useState<EventoAgenda[] | null>(null)

  useEffect(() => {
    proximosEventos(3)
      .then((r) => setAgenda(r.conectado ? r.eventos : null))
      .catch(() => setAgenda(null))
  }, [])
  const [erro, setErro] = useState('')

  useEffect(() => {
    const anterior = new Date(agora.getFullYear(), agora.getMonth() - 1, 1)
    Promise.all([
      listarContas(),
      listarCategorias(),
      lancamentosDoMes(agora.getFullYear(), agora.getMonth()),
      ultimosLancamentos(5),
      listarMetas(),
      listarPendencias(),
      listarRecorrentes(),
      agora.getDate() <= 5 ? lancamentosDoMes(anterior.getFullYear(), anterior.getMonth()) : Promise.resolve(null),
    ])
      .then(async ([c, cat, m, u, me, pe, re, mp]) => {
        setContas(c)
        setCategorias(cat)
        setDoMes(m)
        setUltimos(u)
        setMetas(me)
        setPendencias(pe)
        setRecorrentes(re)
        setMesPassado(mp)
        // faturas vencendo nos próximos 3 dias
        const avisos: Aviso[] = []
        for (const cartao of c.filter((x) => x.tipo === 'cartao')) {
          const st = await statusFatura(cartao.id, hoje()).catch(() => null)
          if (st && st.dias_para_vencer <= 3 && Number(st.valor) > 0) {
            avisos.push({ texto: `Fatura ${cartao.nome} vence ${quando(st.dias_para_vencer)}: ${moeda(Number(st.valor))}`, nivel: st.dias_para_vencer <= 1 ? 'ruim' : 'aviso', link: '/contas' })
          }
        }
        setAvisosFatura(avisos)
      })
      .catch((e) => setErro(e.message))
      .finally(() => setCarregado(true))
    // eslint-disable-next-line
  }, [])

  function alternarOculto() {
    ocultarValores(!oculto)
    setOculto(!oculto)
  }

  const resumo = useMemo(() => resumir(doMes, contas), [doMes, contas, oculto])
  const mapaContas = useMemo(() => new Map(contas.map((c) => [c.id, c])), [contas])
  const mapaCats = useMemo(() => new Map(categorias.map((c) => [c.id, c])), [categorias])
  const cartoes = contas.filter((c) => c.tipo === 'cartao')

  const avisos: Aviso[] = [
    ...avisosFatura,
    ...recorrentes
      .filter((r) => r.ativo && r.tipo === 'despesa' && diasAte(r.dia_do_mes) <= 2)
      .map((r) => ({ texto: `${r.descricao} vence ${quando(diasAte(r.dia_do_mes))}: ${moeda(Number(r.valor))}`, nivel: 'aviso' as const, link: '/recorrentes' })),
    ...usoDosLimites(doMes, categorias)
      .filter((u) => u.pct >= 80)
      .map((u) => ({
        texto: `${u.categoria.nome}: ${Math.round(u.pct)}% do limite (${moeda(u.gasto)} de ${moeda(Number(u.categoria.limite_mensal))})`,
        nivel: u.pct >= 100 ? ('ruim' as const) : ('aviso' as const),
        link: '/categorias',
      })),
  ]

  const abertas = pendencias.filter((p) => !p.quitado_em)
  const meDevem = abertas.filter((p) => p.sentido === 'me_deve').reduce((s, p) => s + Number(p.valor), 0)
  const euDevo = abertas.filter((p) => p.sentido === 'eu_devo').reduce((s, p) => s + Number(p.valor), 0)

  const resumoPassado = mesPassado && mesPassado.length > 0 ? resumir(mesPassado, contas) : null
  const topPassado = mesPassado ? gastoPorCategoria(mesPassado, categorias).slice(0, 3) : []
  const estouradas = mesPassado ? usoDosLimites(mesPassado, categorias).filter((u) => u.pct >= 100) : []
  const anterior = new Date(agora.getFullYear(), agora.getMonth() - 1, 1)
  const dataTexto = agora.toLocaleDateString('pt-BR', { weekday: 'short', day: 'numeric', month: 'short' })

  return (
    <main className="pagina painel">
      <div className="topo largo">
        <div>
          <div className="sub">{dataTexto}</div>
          <h1>
            {saudacao()}, {NOME}
          </h1>
        </div>
        <button className="icone-btn" aria-label={oculto ? 'Mostrar valores' : 'Esconder valores'} aria-pressed={oculto} onClick={alternarOculto}>
          <Icon nome={oculto ? 'olhoFechado' : 'olho'} tamanho={20} />
        </button>
      </div>

      {erro && <div className="erro largo">{erro}</div>}

      <div className="bloco destaque largo" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <span className="rotulo">Sobra em {nomeMes(agora.getMonth())}</span>
        <span className="numero grande">{moeda(resumo.sobra)}</span>
        <span style={{ fontSize: 13 }}>
          Entrou {moeda(resumo.entrou)} · saiu {moeda(resumo.saiu)}
        </span>
      </div>

      {avisos.length > 0 && (
        <section className="bloco largo" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {avisos.map((a, i) => (
            <Link key={i} to={a.link} style={{ display: 'flex', gap: 10, alignItems: 'center', color: 'var(--texto)', fontSize: 14 }}>
              <span className="bolinha" style={{ background: a.nivel === 'ruim' ? 'var(--perigo)' : 'var(--alerta)' }} />
              <span style={{ flex: 1 }}>{a.texto}</span>
            </Link>
          ))}
        </section>
      )}

      {resumoPassado && (
        <section className="bloco largo" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div className="cab">
            <h2>Resumo de {nomeMes(anterior.getMonth())}</h2>
            <span className={resumoPassado.sobra >= 0 ? 'ok' : 'ruim'} style={{ fontWeight: 600 }}>
              {resumoPassado.sobra >= 0 ? 'Sobrou ' : 'Faltou '}
              {moeda(Math.abs(resumoPassado.sobra))}
            </span>
          </div>
          <span className="pequeno">
            Entrou {moeda(resumoPassado.entrou)} · saiu {moeda(resumoPassado.saiu)}
          </span>
          {topPassado.length > 0 && (
            <span style={{ fontSize: 14 }}>Onde mais gastou: {topPassado.map((t) => `${t.nome} (${moeda(t.valor)})`).join(', ')}</span>
          )}
          {estouradas.length > 0 && (
            <span className="ruim" style={{ fontSize: 14 }}>Passou do limite: {estouradas.map((u) => u.categoria.nome).join(', ')}</span>
          )}
        </section>
      )}

      {carregado && contas.length === 0 && (
        <div className="dica largo">
          Comece cadastrando suas contas e cartões. <Link to="/contas">Cadastrar agora</Link>
        </div>
      )}

      <div className="coluna">
      {cartoes.length > 0 && (
        <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <h2>Faturas</h2>
          <div className="grade-2">
            {cartoes.map((c) => (
              <CartaoFatura key={c.id} conta={c} versao={oculto ? 1 : 0} />
            ))}
          </div>
        </section>
      )}

      {metas.length > 0 && (
        <section className="bloco" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="cab">
            <h2>Metas</h2>
            <Link to="/metas" style={{ fontSize: 13 }}>Ver todas</Link>
          </div>
          {metas.slice(0, 3).map((m) => (
            <div key={m.id} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div className="cab" style={{ fontSize: 14 }}>
                <span style={{ fontWeight: 500 }}>{m.nome}</span>
                <span className="pequeno">
                  {m.tipo === 'dinheiro' ? `${moeda(Number(m.atual))} de ${moeda(Number(m.alvo))}` : `${Number(m.atual)} de ${Number(m.alvo)}`}
                </span>
              </div>
              <BarraMeta m={m} />
              <span className="pequeno">{ritmo(m)}</span>
            </div>
          ))}
        </section>
      )}

      </div>

      <div className="coluna">
      {agenda && (
        <section className="bloco" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <h2 style={{ marginBottom: 4 }}>Agenda</h2>
          {agenda.length === 0 && <div className="vazio">Nada nos próximos 3 dias.</div>}
          <div className="lista">
            {agenda.map((e, i) => (
              <a key={i} className="linha" href={e.link ?? undefined} target="_blank" rel="noreferrer" style={{ color: 'var(--texto)' }}>
                <span className="pequeno" style={{ width: 64, flexShrink: 0 }}>{quandoEvento(e)}</span>
                <div className="meio">
                  <span className="titulo">{e.titulo}</span>
                  {e.local && <span className="pequeno">{e.local}</span>}
                </div>
              </a>
            ))}
          </div>
        </section>
      )}
      {(meDevem > 0 || euDevo > 0) && (
        <Link to="/pendencias" className="bloco" style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--texto)', fontSize: 14 }}>
          {meDevem > 0 && <span>Te devem <b className="ok">{moeda(meDevem)}</b></span>}
          {euDevo > 0 && <span>Você deve <b>{moeda(euDevo)}</b></span>}
        </Link>
      )}

      <section className="bloco">
        <div className="cab" style={{ marginBottom: 4 }}>
          <h2>Últimos lançamentos</h2>
          <Link to="/financas" style={{ fontSize: 13 }}>
            Ver o mês
          </Link>
        </div>
        <div className="lista">
          {ultimos.map((l) => (
            <LinhaLancamento key={l.id} l={l} contas={mapaContas} categorias={mapaCats} />
          ))}
          {carregado && ultimos.length === 0 && <div className="vazio">Nada lançado ainda. Toque no + para começar.</div>}
        </div>
      </section>
      </div>
    </main>
  )
}
