import { useEffect, useState, type FormEvent } from 'react'
import { configTrava, conferirDigital, conferirPin, desligarTrava } from '../lib/trava'
import { supabase } from '../lib/supabase'

export function Trava({ onDestravar }: { onDestravar: () => void }) {
  const cfg = configTrava()
  const [pin, setPin] = useState('')
  const [erro, setErro] = useState('')

  async function digital() {
    setErro('')
    if (await conferirDigital()) onDestravar()
    else setErro('Não deu certo. Tente de novo.')
  }

  useEffect(() => {
    if (cfg?.modo === 'digital') digital()
    // eslint-disable-next-line
  }, [])

  async function enviar(e: FormEvent) {
    e.preventDefault()
    if (await conferirPin(pin)) onDestravar()
    else {
      setErro('PIN incorreto.')
      setPin('')
    }
  }

  return (
    <main className="pagina" style={{ justifyContent: 'center', maxWidth: 380, paddingBottom: 40, alignItems: 'stretch' }}>
      <img src="/icon.svg" alt="" width={64} height={64} style={{ borderRadius: 18 }} />
      <h1>App travado</h1>
      {cfg?.modo === 'digital' ? (
        <button className="botao" onClick={digital}>Destravar com digital ou rosto</button>
      ) : (
        <form onSubmit={enviar} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="campo">
            <label htmlFor="pin">Seu PIN</label>
            <input id="pin" type="password" inputMode="numeric" autoComplete="off" autoFocus value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 8))} />
          </div>
          <button className="botao" disabled={pin.length < 4}>Destravar</button>
        </form>
      )}
      {erro && <div className="erro" role="alert">{erro}</div>}
      <button className="botao sec" onClick={() => { desligarTrava(); supabase.auth.signOut() }}>Esqueci: sair e entrar com a senha</button>
    </main>
  )
}
