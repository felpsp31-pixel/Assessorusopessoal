const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

const CHAVE_OCULTO = 'assessor:ocultar-valores'
let oculto = (() => {
  try {
    return localStorage.getItem(CHAVE_OCULTO) === '1'
  } catch {
    return false
  }
})()

export const valoresOcultos = () => oculto
export function ocultarValores(sim: boolean) {
  oculto = sim
  try {
    localStorage.setItem(CHAVE_OCULTO, sim ? '1' : '0')
  } catch {
    /* sem armazenamento: vale só nesta sessão */
  }
}

/** Valor em reais; com "esconder valores" ligado, mostra R$ ••••. */
export const moeda = (v: number) => (oculto ? 'R$ ••••' : brl.format(v))

/** Data local de hoje no formato AAAA-MM-DD (sem cair no fuso UTC). */
export function hoje(): string {
  const d = new Date()
  return paraISO(d)
}

export function paraISO(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const dia = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${dia}`
}

/** "2027-02-10" -> "10/02" */
export function diaMes(iso: string): string {
  const [, m, d] = iso.split('-')
  return `${d}/${m}`
}

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']

export const nomeMes = (mes: number) => MESES[mes]

/** Primeiro e último dia do mês (ano, mes 0-11). */
export function limitesMes(ano: number, mes: number): { inicio: string; fim: string } {
  return { inicio: paraISO(new Date(ano, mes, 1)), fim: paraISO(new Date(ano, mes + 1, 0)) }
}

export function plural(n: number, um: string, varios: string) {
  return `${n} ${n === 1 ? um : varios}`
}

/** Lê "1.234,56", "1234.56" ou "600" e devolve número. */
export function lerValor(texto: string): number {
  const limpo = texto.replace(/[^\d,.-]/g, '')
  const normal = limpo.includes(',') ? limpo.replace(/\./g, '').replace(',', '.') : limpo
  const n = Number(normal)
  return Number.isFinite(n) ? n : NaN
}

/** Soma meses a uma data AAAA-MM-DD mantendo o dia (ou o último dia do mês, se for curto). */
export function somarMeses(iso: string, n: number, dia?: number): string {
  const [a, m, d] = iso.split('-').map(Number)
  const alvo = new Date(a, m - 1 + n, 1)
  const ultimo = new Date(alvo.getFullYear(), alvo.getMonth() + 1, 0).getDate()
  return paraISO(new Date(alvo.getFullYear(), alvo.getMonth(), Math.min(dia ?? d, ultimo)))
}

/** "2027-02-10" -> "10/02/2027" */
export const dataBR = (iso: string) => iso.split('-').reverse().join('/')
