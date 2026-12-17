// Volta do login do Google: confere o "state" assinado, troca o código pelo token
// e guarda a conexão. Depois devolve a pessoa para o app.
// Esta função é aberta (sem login do app), porque quem chega aqui é o navegador vindo do Google.

const SUPA = Deno.env.get('SUPABASE_URL')!
const SERVICO = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const VALIDADE_MS = 15 * 60 * 1000

const b64url = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const deB64url = (s: string) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)))

async function assinar(texto: string) {
  const chave = await crypto.subtle.importKey('raw', new TextEncoder().encode(Deno.env.get('STATE_SECRET')!), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return b64url(new Uint8Array(await crypto.subtle.sign('HMAC', chave, new TextEncoder().encode(texto))))
}

const escapar = (t: string) => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

function pagina(msg: string, status = 400) {
  const html = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Assessor</title>
<body style="font-family:system-ui;background:#0f1311;color:#eef2ee;padding:32px"><h2>Não deu certo</h2><p>${escapar(msg)}</p><p>Volte ao app e tente conectar de novo.</p></body>`
  return new Response(html, { status, headers: { 'Content-Type': 'text/html; charset=utf-8' } })
}

Deno.serve(async (req) => {
  const url = new URL(req.url)
  const code = url.searchParams.get('code')
  const state = url.searchParams.get('state') ?? ''
  const erroGoogle = url.searchParams.get('error')

  // Confere o state antes de qualquer coisa
  const [dados, assinatura] = state.split('.')
  if (!dados || !assinatura || (await assinar(dados)) !== assinatura) return pagina('Pedido de conexão inválido.')
  let info: { u: string; o: string; t: number }
  try {
    info = JSON.parse(deB64url(dados))
  } catch {
    return pagina('Pedido de conexão inválido.')
  }
  if (Date.now() - info.t > VALIDADE_MS) return pagina('O pedido de conexão expirou.')
  const voltar = (q: string) => Response.redirect(`${info.o}/mais?google=${q}`, 302)

  if (erroGoogle || !code) return voltar('cancelado')

  // Troca o código pelos tokens
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: Deno.env.get('GOOGLE_CLIENT_ID')!,
      client_secret: Deno.env.get('GOOGLE_CLIENT_SECRET')!,
      redirect_uri: `${SUPA}/functions/v1/google_callback`,
      grant_type: 'authorization_code',
    }),
  })
  const tok = await r.json()
  if (!r.ok) return pagina(`O Google recusou: ${tok.error_description ?? tok.error}`)

  // Permissões que a pessoa marcou na tela do Google
  const escopos = String(tok.scope ?? '')
  if (!escopos.includes('calendar.app.created')) return voltar('sem_permissao')

  let email: string | null = null
  try {
    email = JSON.parse(deB64url(String(tok.id_token).split('.')[1])).email ?? null
  } catch {
    /* sem e-mail, tudo bem */
  }

  const linha: Record<string, unknown> = { user_id: info.u, email, conectado_em: new Date().toISOString() }
  if (tok.refresh_token) linha.refresh_token = tok.refresh_token
  else return pagina('O Google não devolveu a permissão de acesso contínuo. Remova o acesso do app em myaccount.google.com/permissions e conecte de novo.')

  const s = await fetch(`${SUPA}/rest/v1/google_conexoes?on_conflict=user_id`, {
    method: 'POST',
    headers: { apikey: SERVICO, Authorization: `Bearer ${SERVICO}`, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates' },
    body: JSON.stringify(linha),
  })
  if (!s.ok) return pagina('Não consegui salvar a conexão.', 500)

  return voltar('ok')
})
