import { supabase } from './supabase'

export interface EventoAgenda {
  titulo: string
  inicio: string
  fim: string
  dia_inteiro: boolean
  local: string | null
  link: string | null
}

async function chamar<T>(acao: string, extra: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase.functions.invoke('google_agenda', { body: { acao, ...extra } })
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
  return data as T
}

export const statusGoogle = () => chamar<{ conectado: boolean; email: string | null; ultima_sinc: string | null }>('status')
export const sincronizarGoogle = () => chamar<{ conectado: boolean; eventos?: number }>('sincronizar')
export const desconectarGoogle = () => chamar<{ conectado: boolean }>('desconectar')
export const proximosEventos = (dias = 3) => chamar<{ conectado: boolean; eventos: EventoAgenda[] }>('eventos', { dias })

export async function conectarGoogle() {
  const { url } = await chamar<{ url: string }>('link', { origem: window.location.origin })
  window.location.href = url
}

/** Depois de mudar cartões, recorrentes ou metas: atualiza a agenda sem travar a tela. */
export function atualizarAgendaDepois() {
  sincronizarGoogle().catch(() => {})
}
