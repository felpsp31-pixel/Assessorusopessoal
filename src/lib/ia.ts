import { supabase } from './supabase'
import { hoje } from './format'
import type { Categoria, Conta, TipoLancamento } from './types'

export interface Interpretado {
  tipo: TipoLancamento
  valor_total: number
  descricao: string
  data: string
  parcelas: number
  conta_id: string | null
  conta_destino_id: string | null
  categoria_id: string | null
  transcricao: string | null
  duvida: string | null
}

function paraBase64(blob: Blob): Promise<string> {
  return new Promise((ok, falha) => {
    const r = new FileReader()
    r.onload = () => ok(String(r.result).split(',')[1] ?? '')
    r.onerror = () => falha(r.error)
    r.readAsDataURL(blob)
  })
}

/** Reduz a foto para no máximo 1600 px e JPEG, para subir rápido. */
export async function comprimirFoto(arquivo: File): Promise<Blob> {
  const img = await createImageBitmap(arquivo)
  const escala = Math.min(1, 1600 / Math.max(img.width, img.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(img.width * escala)
  canvas.height = Math.round(img.height * escala)
  canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
  return new Promise((ok, falha) => canvas.toBlob((b) => (b ? ok(b) : falha(new Error('Não consegui ler a foto.'))), 'image/jpeg', 0.82))
}

export async function interpretar(tipo: 'audio' | 'foto', arquivo: Blob, contas: Conta[], categorias: Categoria[]): Promise<Interpretado> {
  const body = {
    tipo,
    mime: (arquivo.type || (tipo === 'audio' ? 'audio/webm' : 'image/jpeg')).split(';')[0],
    dados: await paraBase64(arquivo),
    hoje: hoje(),
    contas: contas.map(({ id, nome, tipo }) => ({ id, nome, tipo })),
    categorias: categorias.map(({ id, nome, tipo }) => ({ id, nome, tipo })),
  }
  const { data, error } = await supabase.functions.invoke('interpretar', { body })
  if (error) {
    let msg = error.message
    try {
      msg = (await (error as { context?: Response }).context?.json())?.erro ?? msg
    } catch {
      /* mantém a mensagem original */
    }
    throw new Error(msg)
  }
  if (data?.erro) throw new Error(data.erro)
  return data as Interpretado
}

/** Guarda a foto do recibo na pasta privada do usuário e devolve o caminho. */
export async function guardarRecibo(foto: Blob): Promise<string | null> {
  const { data: u } = await supabase.auth.getUser()
  if (!u.user) return null
  const caminho = `${u.user.id}/${crypto.randomUUID()}.jpg`
  const { error } = await supabase.storage.from('recibos').upload(caminho, foto, { contentType: 'image/jpeg' })
  return error ? null : caminho
}

/** Grava áudio pelo microfone. Chame parar() para receber o arquivo. */
export async function comecarGravacao(): Promise<{ parar: () => Promise<Blob>; cancelar: () => void }> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
  const tipos = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg']
  const mimeType = tipos.find((t) => MediaRecorder.isTypeSupported(t))
  const rec = new MediaRecorder(stream, mimeType ? { mimeType } : undefined)
  const pedacos: Blob[] = []
  rec.ondataavailable = (e) => e.data.size && pedacos.push(e.data)
  rec.start()
  const desligar = () => stream.getTracks().forEach((t) => t.stop())
  return {
    parar: () =>
      new Promise((ok) => {
        rec.onstop = () => {
          desligar()
          ok(new Blob(pedacos, { type: rec.mimeType || 'audio/webm' }))
        }
        rec.stop()
      }),
    cancelar: () => {
      rec.onstop = null
      if (rec.state !== 'inactive') rec.stop()
      desligar()
    },
  }
}

export interface ItemFatura {
  data: string
  descricao: string
  valor: number
  credito: boolean
  parcela_num: number
  parcela_total: number
  categoria_id: string | null
}

export async function lerFatura(arquivo: Blob, categorias: Categoria[]): Promise<{ vencimento: string | null; total: number | null; itens: ItemFatura[] }> {
  const body = {
    mime: arquivo.type || 'application/pdf',
    dados: await paraBase64(arquivo),
    categorias: categorias.filter((c) => c.tipo === 'despesa').map(({ id, nome, tipo }) => ({ id, nome, tipo })),
  }
  const { data, error } = await supabase.functions.invoke('ler_fatura', { body })
  if (error) {
    let msg = error.message
    try {
      msg = (await (error as { context?: Response }).context?.json())?.erro ?? msg
    } catch {
      /* mantém */
    }
    throw new Error(msg)
  }
  if (data?.erro) throw new Error(data.erro)
  return data
}
