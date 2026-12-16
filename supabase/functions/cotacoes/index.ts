// Atualiza investimentos: renda fixa pelo CDI (Banco Central) e ações pelo preço atual (brapi).

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

interface PedidoCdi { id: string; valor_aplicado: number; percentual_cdi: number; data_aplicacao: string }
interface Pedido { cdi: PedidoCdi[]; tickers: string[] }

const br = (iso: string) => iso.split('-').reverse().join('/') // AAAA-MM-DD -> DD/MM/AAAA

/** Taxas diárias do CDI (série 12 do SGS, em % ao dia) desde a data pedida. */
async function taxasCdi(desde: string, ate: string): Promise<{ data: string; taxa: number }[]> {
  const url = `https://api.bcb.gov.br/dados/serie/bcdata.sgs.12/dados?formato=json&dataInicial=${br(desde)}&dataFinal=${br(ate)}`
  if (desde >= ate) return [] // aplicado hoje: ainda não rendeu
  const r = await fetch(url, { headers: { Accept: 'application/json' } })
  // 404 = ainda não há taxa publicada nesse período (ex.: aplicado ontem)
  if (r.status === 404) return []
  if (!r.ok) throw new Error(`Banco Central respondeu ${r.status}`)
  const linhas = (await r.json().catch(() => [])) as { data: string; valor: string }[]
  if (!Array.isArray(linhas)) return []
  return linhas.map((l) => ({ data: l.data.split('/').reverse().join('-'), taxa: Number(l.valor) }))
}

async function precos(tickers: string[]): Promise<Record<string, number>> {
  if (!tickers.length) return {}
  const token = Deno.env.get('BRAPI_TOKEN')
  const saida: Record<string, number> = {}
  // um por vez: sem token, a brapi aceita só um ativo por pedido
  for (const t of tickers) {
    const url = `https://brapi.dev/api/quote/${encodeURIComponent(t)}${token ? `?token=${token}` : ''}`
    const r = await fetch(url)
    if (!r.ok) continue
    const j = await r.json()
    const p = j?.results?.[0]?.regularMarketPrice
    if (typeof p === 'number') saida[t] = p
  }
  return saida
}

/** Só aceita quem está logado no app (não basta a chave pública). */
async function usuarioLogado(req: Request): Promise<boolean> {
  const auth = req.headers.get('Authorization') ?? ''
  if (!auth.startsWith('Bearer ')) return false
  const r = await fetch(`${Deno.env.get('SUPABASE_URL')}/auth/v1/user`, {
    headers: { Authorization: auth, apikey: Deno.env.get('SUPABASE_ANON_KEY') ?? '' },
  })
  return r.ok
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  const responder = (corpo: unknown, status = 200) =>
    new Response(JSON.stringify(corpo), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

  if (!(await usuarioLogado(req))) return responder({ erro: 'Entre no app para usar.' }, 401)

  try {
    const p = (await req.json()) as Pedido
    const hoje = new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10) // horário de Brasília
    const cdi: Record<string, { valor_atual: number }> = {}

    if (p.cdi?.length) {
      const maisAntiga = p.cdi.map((x) => x.data_aplicacao).sort()[0]
      const taxas = await taxasCdi(maisAntiga, hoje)
      for (const inv of p.cdi) {
        let fator = 1
        for (const t of taxas) {
          if (t.data > inv.data_aplicacao) fator *= 1 + (t.taxa / 100) * (inv.percentual_cdi / 100)
        }
        cdi[inv.id] = { valor_atual: Math.round(inv.valor_aplicado * fator * 100) / 100 }
      }
    }

    const tickers = [...new Set((p.tickers ?? []).map((t) => t.trim().toUpperCase()).filter(Boolean))]
    return responder({ cdi, precos: await precos(tickers), atualizado_em: new Date().toISOString() })
  } catch (e) {
    return responder({ erro: (e as Error).message }, 500)
  }
})
