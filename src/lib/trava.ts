// Trava do app: digital/rosto do aparelho (WebAuthn) ou um PIN guardado neste aparelho.
// É uma trava local de conveniência: os dados continuam protegidos pelo login.

const CHAVE = 'assessor:trava'
const MINUTOS_LIVRE = 5 // volta a pedir depois de 5 min fora do app

interface Config {
  modo: 'digital' | 'pin'
  credencial?: string // id da credencial (base64url)
  pinHash?: string
}

export function configTrava(): Config | null {
  try {
    return JSON.parse(localStorage.getItem(CHAVE) ?? 'null')
  } catch {
    return null
  }
}

export function desligarTrava() {
  localStorage.removeItem(CHAVE)
}

const b64 = (buf: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const deB64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))

async function hash(pin: string) {
  return b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('assessor:' + pin)))
}

export async function temDigital(): Promise<boolean> {
  try {
    return !!window.PublicKeyCredential && (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable())
  } catch {
    return false
  }
}

export async function ligarDigital(email: string) {
  const cred = (await navigator.credentials.create({
    publicKey: {
      challenge: crypto.getRandomValues(new Uint8Array(32)),
      rp: { name: 'Assessor', id: location.hostname },
      user: { id: crypto.getRandomValues(new Uint8Array(16)), name: email, displayName: 'Assessor' },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' },
      timeout: 60_000,
    },
  })) as PublicKeyCredential | null
  if (!cred) throw new Error('Cancelado.')
  localStorage.setItem(CHAVE, JSON.stringify({ modo: 'digital', credencial: b64(cred.rawId) } satisfies Config))
}

export async function ligarPin(pin: string) {
  localStorage.setItem(CHAVE, JSON.stringify({ modo: 'pin', pinHash: await hash(pin) } satisfies Config))
}

export async function conferirDigital(): Promise<boolean> {
  const c = configTrava()
  if (!c?.credencial) return false
  try {
    const r = await navigator.credentials.get({
      publicKey: {
        challenge: crypto.getRandomValues(new Uint8Array(32)),
        allowCredentials: [{ type: 'public-key', id: deB64(c.credencial) }],
        userVerification: 'required',
        timeout: 60_000,
      },
    })
    return !!r
  } catch {
    return false
  }
}

export async function conferirPin(pin: string): Promise<boolean> {
  const c = configTrava()
  return !!c?.pinHash && (await hash(pin)) === c.pinHash
}

// Controle de quando pedir de novo
let saiuEm = 0
export function precisaDestravar(destravadoUmaVez: boolean) {
  if (!configTrava()) return false
  if (!destravadoUmaVez) return true
  return saiuEm > 0 && Date.now() - saiuEm > MINUTOS_LIVRE * 60_000
}
export function marcarSaida() {
  saiuEm = Date.now()
}
export function marcarVolta() {
  const passou = saiuEm > 0 && Date.now() - saiuEm > MINUTOS_LIVRE * 60_000
  saiuEm = 0
  return passou
}
