// Lê o PDF (ou a foto) de uma fatura de cartão com o Gemini e devolve as compras.

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const MODELOS = (Deno.env.get('GEMINI_MODEL') ?? 'gemini-3.5-flash-lite,gemini-3.6-flash,gemini-2.5-flash')
  .split(',')
  .map((m) => m.trim())
  .filter(Boolean)

interface Item { id: string; nome: string; tipo: string }
interface Pedido { mime: string; dados: string; categorias: Item[] }

const ESQUEMA = {
  type: 'OBJECT',
  properties: {
    vencimento: { type: 'STRING', nullable: true, description: 'AAAA-MM-DD' },
    total: { type: 'NUMBER', nullable: true },
    itens: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          data: { type: 'STRING', description: 'AAAA-MM-DD da compra' },
          descricao: { type: 'STRING' },
          valor: { type: 'NUMBER', description: 'valor da parcela desta fatura, positivo' },
          credito: { type: 'BOOLEAN', description: 'true para estorno/crédito' },
          parcela_num: { type: 'INTEGER' },
          parcela_total: { type: 'INTEGER' },
          categoria_id: { type: 'STRING', nullable: true },
        },
        required: ['data', 'descricao', 'valor', 'credito', 'parcela_num', 'parcela_total'],
      },
    },
  },
  required: ['itens'],
}

function instrucoes(p: Pedido) {
  return `Este arquivo é a fatura de um cartão de crédito brasileiro. Extraia TODOS os lançamentos.
Regras:
- Ignore pagamentos da fatura anterior ("PAGAMENTO", "PAGTO RECEBIDO"), saldo anterior, juros totais e linhas de resumo.
- Estornos e créditos: credito = true e valor positivo.
- Compras parceladas aparecem como "03/10" ou "PARC 3/10": parcela_num = 3, parcela_total = 10. Sem parcela: 1 e 1.
- valor é o valor cobrado NESTA fatura (o da parcela), sempre positivo.
- data: a data da compra. Se a fatura mostrar só dia/mês, deduza o ano pelo vencimento (compras de dezembro numa fatura de janeiro são do ano anterior).
- descricao: nome do estabelecimento, limpo e com iniciais maiúsculas (ex.: "Supermercado Bh", "Uber").
- categoria_id: escolha a categoria da lista que melhor combina; se nenhuma, a "Outros".
- vencimento: a data de vencimento da fatura. total: o valor total da fatura.

Categorias:
${p.categorias.map((c) => `- ${c.id}: ${c.nome}`).join('\n')}`
}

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
    if (!p?.dados || !p?.mime) return responder({ erro: 'Pedido inválido.' }, 400)
    if (p.dados.length > 20_000_000) return responder({ erro: 'Arquivo grande demais (máx. 15 MB).' }, 413)

    const corpo = {
      contents: [{ role: 'user', parts: [{ text: instrucoes(p) }, { inline_data: { mime_type: p.mime, data: p.dados } }] }],
      generationConfig: { responseMimeType: 'application/json', responseSchema: ESQUEMA, temperature: 0 },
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
      if (!r.ok) {
        const msg = String(json?.error?.message ?? '')
        if (/password|encrypt/i.test(msg)) return responder({ erro: 'O PDF tem senha. Tire a senha e tente de novo.' }, 400)
        throw new Error(msg || `Gemini respondeu ${r.status}`)
      }
      const texto = json?.candidates?.[0]?.content?.parts?.map((x: { text?: string }) => x.text ?? '').join('') ?? ''
      return responder({ modelo, ...JSON.parse(texto) })
    }
    throw new Error(`Nenhum modelo do Gemini disponível agora (${ultimoErro}).`)
  } catch (e) {
    return responder({ erro: (e as Error).message }, 500)
  }
})
