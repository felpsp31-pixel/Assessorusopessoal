// Lê um áudio ou a foto de um recibo com o Gemini e devolve os campos do lançamento.
// A chave fica no segredo GEMINI_API_KEY do Supabase; o app nunca a vê.

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

// Tenta na ordem; pula para o próximo se o modelo não existir ou estiver sem cota.
const MODELOS = (Deno.env.get('GEMINI_MODEL') ?? 'gemini-3.5-flash-lite,gemini-3.6-flash,gemini-2.5-flash')
  .split(',')
  .map((m) => m.trim())
  .filter(Boolean)

interface Item { id: string; nome: string; tipo: string }
interface Pedido {
  tipo: 'audio' | 'foto'
  mime: string
  dados: string // base64
  hoje: string // AAAA-MM-DD
  contas: Item[]
  categorias: Item[]
}

const ESQUEMA = {
  type: 'OBJECT',
  properties: {
    tipo: { type: 'STRING', enum: ['despesa', 'receita', 'transferencia'] },
    valor_total: { type: 'NUMBER' },
    descricao: { type: 'STRING' },
    data: { type: 'STRING', description: 'AAAA-MM-DD' },
    parcelas: { type: 'INTEGER' },
    conta_id: { type: 'STRING', nullable: true },
    conta_destino_id: { type: 'STRING', nullable: true },
    categoria_id: { type: 'STRING', nullable: true },
    transcricao: { type: 'STRING', nullable: true },
    duvida: { type: 'STRING', nullable: true },
  },
  required: ['tipo', 'valor_total', 'descricao', 'data', 'parcelas'],
}

function instrucoes(p: Pedido) {
  const lista = (xs: Item[]) => xs.map((x) => `- ${x.id}: ${x.nome} (${x.tipo})`).join('\n')
  return `Você preenche lançamentos de um app de finanças pessoais em português do Brasil.
Hoje é ${p.hoje}.
${p.tipo === 'audio'
    ? 'O áudio é a pessoa descrevendo um gasto, uma entrada ou uma transferência. Coloque em "transcricao" o que ela disse.'
    : 'A imagem é um recibo, cupom fiscal ou comprovante. Use o valor TOTAL pago e o nome da loja como descrição.'}

Regras:
- valor_total é o valor total da compra em reais (ex.: "600 em 6x" => 600 e parcelas 6). Sem parcelamento, parcelas = 1.
- data: se não for dita, use hoje. "ontem" = dia anterior a hoje.
- conta_id: escolha da lista de contas pelo nome falado ("no Inter", "no Nubank", "no Mercado Pago", "no débito", "no pix"). Se não der para saber, null.
- categoria_id: escolha da lista a que melhor combina com o gasto ou a entrada; se nenhuma servir, use a categoria "Outros" se existir.
- tipo transferencia só quando a pessoa fala em pagar fatura ou mover dinheiro entre contas dela; aí preencha conta_id (origem) e conta_destino_id.
- descricao curta, com inicial maiúscula (ex.: "Tênis", "Almoço", "Supermercado BH").
- Se algo importante ficou incerto, explique em uma frase curta em "duvida".

Contas:
${lista(p.contas)}

Categorias:
${lista(p.categorias)}`
}

async function chamarGemini(chave: string, p: Pedido) {
  const corpo = {
    contents: [{ role: 'user', parts: [{ text: instrucoes(p) }, { inline_data: { mime_type: p.mime, data: p.dados } }] }],
    generationConfig: { responseMimeType: 'application/json', responseSchema: ESQUEMA, temperature: 0.1 },
  }
  let ultimoErro = ''
  for (const modelo of MODELOS) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': chave },
      body: JSON.stringify(corpo),
    })
    if (r.status === 404 || r.status === 429) {
      ultimoErro = `${modelo}: ${r.status}`
      continue
    }
    const json = await r.json()
    if (!r.ok) throw new Error(json?.error?.message ?? `Gemini respondeu ${r.status}`)
    const texto = json?.candidates?.[0]?.content?.parts?.map((x: { text?: string }) => x.text ?? '').join('') ?? ''
    return { modelo, resultado: JSON.parse(texto) }
  }
  throw new Error(`Nenhum modelo do Gemini disponível agora (${ultimoErro}). Tente de novo em alguns minutos.`)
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
    const chave = Deno.env.get('GEMINI_API_KEY')
    if (!chave) return responder({ erro: 'Falta o segredo GEMINI_API_KEY no Supabase.' }, 500)

    const p = (await req.json()) as Pedido
    if (!p?.dados || !p?.mime || !['audio', 'foto'].includes(p.tipo)) return responder({ erro: 'Pedido inválido.' }, 400)
    if (p.dados.length > 14_000_000) return responder({ erro: 'Arquivo grande demais.' }, 413)

    const { modelo, resultado } = await chamarGemini(chave, p)
    return responder({ modelo, ...resultado })
  } catch (e) {
    return responder({ erro: (e as Error).message }, 500)
  }
})
