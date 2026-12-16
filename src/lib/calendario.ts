import type { Conta, Recorrente } from './types'

const pad = (n: number) => String(n).padStart(2, '0')
const esc = (s: string) => s.replace(/[\;,]/g, (c) => '\\' + c)

/** Próxima data (a partir de hoje) com o dia do mês pedido. */
function proxima(dia: number): Date {
  const h = new Date()
  const ultimo = (a: number, m: number) => new Date(a, m + 1, 0).getDate()
  let d = new Date(h.getFullYear(), h.getMonth(), Math.min(dia, ultimo(h.getFullYear(), h.getMonth())))
  if (d < new Date(h.getFullYear(), h.getMonth(), h.getDate())) {
    const a = h.getMonth() === 11 ? h.getFullYear() + 1 : h.getFullYear()
    const m = (h.getMonth() + 1) % 12
    d = new Date(a, m, Math.min(dia, ultimo(a, m)))
  }
  return d
}

function evento(uid: string, titulo: string, dia: number, descricao: string) {
  const d = proxima(dia)
  const data = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`
  // dia 29-31: cai no último dia nos meses mais curtos
  const regra = dia >= 29 ? `FREQ=MONTHLY;BYMONTHDAY=${dia},-1;BYSETPOS=1` : `FREQ=MONTHLY;BYMONTHDAY=${dia}`
  return [
    'BEGIN:VEVENT',
    `UID:${uid}@assessor`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`,
    `DTSTART;VALUE=DATE:${data}`,
    `RRULE:${regra}`,
    `SUMMARY:${esc(titulo)}`,
    `DESCRIPTION:${esc(descricao)}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${esc(titulo)}`,
    'TRIGGER:-PT15H', // véspera, às 9h
    'END:VALARM',
    'END:VEVENT',
  ].join('\r\n')
}

/** Arquivo de calendário com um aviso na véspera de cada vencimento, todo mês. */
export function baixarLembretes(cartoes: Conta[], fixas: Recorrente[]) {
  const eventos = [
    ...cartoes.filter((c) => c.dia_vencimento).map((c) => evento(`fatura-${c.id}`, `Vence a fatura: ${c.nome}`, c.dia_vencimento!, 'Lembrete do Assessor')),
    ...fixas.map((r) => evento(`fixa-${r.id}`, `Vence: ${r.descricao}`, r.dia_do_mes, 'Conta fixa · Assessor')),
  ]
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Assessor//PT-BR', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:Vencimentos', ...eventos, 'END:VCALENDAR'].join('\r\n')
  const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = 'vencimentos.ics'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
  return eventos.length
}
