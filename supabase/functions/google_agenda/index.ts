// Google Agenda: gera o link de login, sincroniza vencimentos e metas numa agenda "Assessor"
// (com lembrete na véspera) e lê os próximos compromissos da agenda principal.
// Segredos: GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, STATE_SECRET.

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const SUPA = Deno.env.get('SUPABASE_URL')!
const SERVICO = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const ESCOPOS = [
  'openid',
  'email',
  'https://www.googleapis.com/auth/calendar.app.created',
  'https://www.googleapis.com/auth/calendar.events.readonly',
].join(' ')
const CAL = 'https://www.googleapis.com/calendar/v3'
const FUSO = 'America/Sao_Paulo'

// ---------- utilidades ----------

const b64url = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

async function assinar(texto: string) {
  const chave = await crypto.subtle.importKey('raw', new TextEncoder().encode(Deno.env.get('STATE_SECRET')!), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return b64url(new Uint8Array(await crypto.subtle.sign('HMAC', chave, new TextEncoder().encode(texto))))
}

/** Usuário logado no app (ou null). */
async function usuario(req: Request): Promise<{ id: string } | null> {
  const auth = req.headers.get('Authorization') ?? ''
  if (!auth.startsWith('Bearer ')) return null
  const r = await fetch(`${SUPA}/auth/v1/user`, { headers: { Authorization: auth, apikey: Deno.env.get('SUPABASE_ANON_KEY') ?? '' } })
  return r.ok ? await r.json() : null
}

/** Consulta ao banco com a chave de serviço (sempre filtrando pelo usuário). */
async function banco(caminho: string, init: RequestInit = {}) {
  const r = await fetch(`${SUPA}/rest/v1/${caminho}`, {
    ...init,
    headers: { apikey: SERVICO, Authorization: `Bearer ${SERVICO}`, 'Content-Type': 'application/json', ...(init.headers ?? {}) },
  })
  if (!r.ok) throw new Error(`Banco: ${r.status} ${await r.text()}`)
  return r.status === 204 ? null : r.json().catch(() => null)
}

async function tokenDeAcesso(refresh: string): Promise<string> {
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: Deno.env.get('GOOGLE_CLIENT_ID')!,
      client_secret: Deno.env.get('GOOGLE_CLIENT_SECRET')!,
      refresh_token: refresh,
      grant_type: 'refresh_token',
    }),
  })
  const j = await r.json()
  if (!r.ok) throw new Error(j.error === 'invalid_grant' ? 'A conexão com o Google expirou. Conecte de novo.' : `Google: ${j.error_description ?? j.error}`)
  return j.access_token
}

async function google(token: string, url: string, init: RequestInit = {}) {
  const r = await fetch(url, { ...init, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...(init.headers ?? {}) } })
  if (r.status === 204 || r.status === 410) return null
  const j = await r.json().catch(() => null)
  if (!r.ok) throw Object.assign(new Error(`Google Agenda: ${j?.error?.message ?? r.status}`), { status: r.status })
  return j
}

// ---------- datas ----------

function hojeBR(): { a: number; m: number; d: number } {
  const [a, m, d] = new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10).split('-').map(Number)
  return { a, m, d }
}
const iso = (a: number, m: number, d: number) => `${a}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
const ultimoDia = (a: number, m: number) => new Date(Date.UTC(a, m, 0)).getUTCDate()

/** Próxima data (hoje ou depois) com esse dia do mês. */
function proxima(dia: number): string {
  const h = hojeBR()
  let { a, m } = h
  if (Math.min(dia, ultimoDia(a, m)) < h.d) {
    m++
    if (m > 12) { m = 1; a++ }
  }
  return iso(a, m, Math.min(dia, ultimoDia(a, m)))
}
const diaSeguinte = (s: string) => new Date(new Date(s + 'T12:00:00Z').getTime() + 86_400_000).toISOString().slice(0, 10)
const regraMensal = (dia: number) => (dia > 28 ? 'RRULE:FREQ=MONTHLY;BYMONTHDAY=-1' : `RRULE:FREQ=MONTHLY;BYMONTHDAY=${dia}`)
const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

// Lembrete às 9h da véspera num evento de dia inteiro = 15 h antes da meia-noite do dia
const VESPERA_9H = 15 * 60
const SEMANA_ANTES_9H = 6 * 24 * 60 + 15 * 60

// ---------- ações ----------

async function sincronizar(uid: string) {
  const [con] = await banco(`google_conexoes?user_id=eq.${uid}&select=*`)
  if (!con) return { conectado: false }
  const token = await tokenDeAcesso(con.refresh_token)

  // Agenda "Assessor" (cria se não existir ou se foi apagada)
  let calId: string | null = con.calendario_id
  if (calId) {
    try {
      await google(token, `${CAL}/calendars/${encodeURIComponent(calId)}`)
    } catch {
      calId = null
    }
  }
  if (!calId) {
    const cal = await google(token, `${CAL}/calendars`, { method: 'POST', body: JSON.stringify({ summary: 'Assessor', description: 'Vencimentos e metas do app Assessor', timeZone: FUSO }) })
    calId = cal.id
  }
  const base = `${CAL}/calendars/${encodeURIComponent(calId!)}/events`

  // Limpa os eventos antigos da agenda Assessor e recria
  let pagina: string | undefined
  do {
    const lista = await google(token, `${base}?maxResults=250&showDeleted=false${pagina ? `&pageToken=${pagina}` : ''}`)
    for (const ev of lista?.items ?? []) await google(token, `${base}/${ev.id}`, { method: 'DELETE' })
    pagina = lista?.nextPageToken
  } while (pagina)

  const [contas, recorrentes, metas] = await Promise.all([
    banco(`contas?user_id=eq.${uid}&ativa=eq.true&tipo=eq.cartao&select=nome,dia_vencimento`),
    banco(`recorrentes?user_id=eq.${uid}&ativo=eq.true&select=descricao,valor,tipo,dia_do_mes`),
    banco(`metas?user_id=eq.${uid}&prazo=not.is.null&select=nome,prazo,alvo,atual,tipo`),
  ])

  const diaInteiro = (data: string) => ({ start: { date: data }, end: { date: diaSeguinte(data) } })
  const eventos: Record<string, unknown>[] = [
    ...contas
      .filter((c: { dia_vencimento: number | null }) => c.dia_vencimento)
      .map((c: { nome: string; dia_vencimento: number }) => ({
        summary: `Vence a fatura: ${c.nome}`,
        ...diaInteiro(proxima(c.dia_vencimento)),
        recurrence: [regraMensal(c.dia_vencimento)],
        reminders: { useDefault: false, overrides: [{ method: 'popup', minutes: VESPERA_9H }] },
      })),
    ...recorrentes.map((r: { descricao: string; valor: number; tipo: string; dia_do_mes: number }) => ({
      summary: r.tipo === 'receita' ? `Entra: ${r.descricao} (${brl(Number(r.valor))})` : `Vence: ${r.descricao} (${brl(Number(r.valor))})`,
      ...diaInteiro(proxima(r.dia_do_mes)),
      recurrence: [regraMensal(r.dia_do_mes)],
      reminders: r.tipo === 'receita' ? { useDefault: false, overrides: [] } : { useDefault: false, overrides: [{ method: 'popup', minutes: VESPERA_9H }] },
      transparency: 'transparent',
    })),
    ...metas
      .filter((m: { prazo: string }) => m.prazo >= iso(hojeBR().a, hojeBR().m, hojeBR().d))
      .map((m: { nome: string; prazo: string }) => ({
        summary: `Prazo da meta: ${m.nome}`,
        ...diaInteiro(m.prazo),
        reminders: { useDefault: false, overrides: [{ method: 'popup', minutes: SEMANA_ANTES_9H }] },
      })),
  ].map((e) => ({ transparency: 'transparent', ...e, description: 'Criado pelo app Assessor. Mudanças feitas aqui são substituídas na próxima sincronização.' }))

  for (const ev of eventos) await google(token, base, { method: 'POST', body: JSON.stringify(ev) })

  await banco(`google_conexoes?user_id=eq.${uid}`, { method: 'PATCH', body: JSON.stringify({ calendario_id: calId, ultima_sinc: new Date().toISOString() }) })
  return { conectado: true, eventos: eventos.length }
}

async function proximosEventos(uid: string, dias: number) {
  const [con] = await banco(`google_conexoes?user_id=eq.${uid}&select=refresh_token,calendario_id`)
  if (!con) return { conectado: false, eventos: [] }
  const token = await tokenDeAcesso(con.refresh_token)
  const agora = new Date()
  const ate = new Date(agora.getTime() + dias * 86_400_000)
  const q = new URLSearchParams({ timeMin: agora.toISOString(), timeMax: ate.toISOString(), singleEvents: 'true', orderBy: 'startTime', maxResults: '15', timeZone: FUSO })
  const j = await google(token, `${CAL}/calendars/primary/events?${q}`)
  const eventos = (j?.items ?? [])
    .filter((e: { status?: string }) => e.status !== 'cancelled')
    .map((e: { summary?: string; start: { date?: string; dateTime?: string }; end: { date?: string; dateTime?: string }; location?: string; htmlLink?: string }) => ({
      titulo: e.summary ?? '(sem título)',
      inicio: e.start.dateTime ?? e.start.date,
      fim: e.end.dateTime ?? e.end.date,
      dia_inteiro: !e.start.dateTime,
      local: e.location ?? null,
      link: e.htmlLink ?? null,
    }))
  return { conectado: true, eventos }
}

// ---------- servidor ----------

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  const responder = (corpo: unknown, status = 200) => new Response(JSON.stringify(corpo), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

  const u = await usuario(req)
  if (!u) return responder({ erro: 'Entre no app para usar.' }, 401)

  try {
    const { acao, origem, dias } = await req.json()

    if (acao === 'link') {
      if (!Deno.env.get('GOOGLE_CLIENT_ID') || !Deno.env.get('GOOGLE_CLIENT_SECRET')) {
        return responder({ erro: 'Faltam os segredos GOOGLE_CLIENT_ID e GOOGLE_CLIENT_SECRET no Supabase.' }, 500)
      }
      if (!/^https?:\/\/[^/]+$/.test(origem ?? '')) return responder({ erro: 'Origem inválida.' }, 400)
      const dados = b64url(new TextEncoder().encode(JSON.stringify({ u: u.id, o: origem, t: Date.now() })))
      const state = `${dados}.${await assinar(dados)}`
      const q = new URLSearchParams({
        client_id: Deno.env.get('GOOGLE_CLIENT_ID')!,
        redirect_uri: `${SUPA}/functions/v1/google_callback`,
        response_type: 'code',
        scope: ESCOPOS,
        access_type: 'offline',
        prompt: 'consent',
        include_granted_scopes: 'true',
        state,
      })
      return responder({ url: `https://accounts.google.com/o/oauth2/v2/auth?${q}` })
    }

    if (acao === 'status') {
      const [con] = await banco(`google_conexoes?user_id=eq.${u.id}&select=email,ultima_sinc,conectado_em`)
      return responder({ conectado: !!con, email: con?.email ?? null, ultima_sinc: con?.ultima_sinc ?? null })
    }

    if (acao === 'sincronizar') return responder(await sincronizar(u.id))

    if (acao === 'eventos') return responder(await proximosEventos(u.id, Math.min(14, Math.max(1, Number(dias) || 3))))

    if (acao === 'desconectar') {
      const [con] = await banco(`google_conexoes?user_id=eq.${u.id}&select=refresh_token`)
      if (con) await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(con.refresh_token)}`, { method: 'POST' }).catch(() => {})
      await banco(`google_conexoes?user_id=eq.${u.id}`, { method: 'DELETE' })
      return responder({ conectado: false })
    }

    return responder({ erro: 'Ação desconhecida.' }, 400)
  } catch (e) {
    return responder({ erro: (e as Error).message }, 500)
  }
})
