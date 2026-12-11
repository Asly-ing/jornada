import { useRef, useState, type FormEvent } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { errorText } from './backend'
import { Brand, Button, Field } from './ui'

type Mode = 'login' | 'register' | 'forgot' | 'reset'
const heading: Record<Mode, string> = {
  login: 'Iniciar sesión', register: 'Crear cuenta',
  forgot: 'Recuperar contraseña', reset: 'Nueva contraseña',
}

export function AuthScreen({ client, recovering, onRecovered, initialError = '' }: {
  client: SupabaseClient; recovering: boolean; onRecovered: () => void; initialError?: string
}) {
  const [screen, setScreen] = useState<Mode>('login')
  const [email, setEmail] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState(initialError)
  const [busy, setBusy] = useState(false)
  const lock = useRef(false)
  const mode = recovering ? 'reset' : screen
  const demoEmail = import.meta.env.VITE_DEMO_EMAIL?.trim()
  const demoPassword = import.meta.env.VITE_DEMO_PASSWORD

  function go(next: Mode, notice = '') {
    setScreen(next)
    setMessage(notice)
    setError('')
  }

  async function run(action: () => Promise<void>) {
    if (lock.current) return
    setError('')
    setMessage('')
    lock.current = true
    setBusy(true)
    try {
      await action()
    } catch (cause) {
      setError(errorText(cause))
    } finally {
      lock.current = false
      setBusy(false)
    }
  }

  function redirectTo(recovery: boolean) {
    const url = new URL(import.meta.env.BASE_URL, window.location.origin)
    if (recovery) url.searchParams.set('auth', 'recuperacion')
    return url.toString()
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const address = email.trim().toLowerCase()
    const password = String(data.get('password') ?? '')
    const name = String(data.get('name') ?? '').trim()
    setMessage('')
    if (mode === 'register' && !name) { setError('Escribe tu nombre.'); return }
    if (mode !== 'reset' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
      setError('Escribe un correo válido, por ejemplo nombre@correo.com.')
      return
    }
    if (mode !== 'forgot' && password.length < 8) { setError('La contraseña debe tener al menos 8 caracteres.'); return }
    if (mode === 'reset' && password !== data.get('confirmation')) { setError('Las contraseñas deben coincidir.'); return }

    void run(async () => {
      if (mode === 'reset') {
        const { error } = await client.auth.updateUser({ password })
        if (error) throw error
        onRecovered()
        return
      }
      if (mode === 'forgot') {
        const { error } = await client.auth.resetPasswordForEmail(address, { redirectTo: redirectTo(true) })
        if (error) throw error
        go('login', 'Si el correo tiene una cuenta, recibirás un enlace para cambiar la contraseña.')
        return
      }
      if (mode === 'register') {
        const { data, error } = await client.auth.signUp({
          email: address, password, options: { data: { name }, emailRedirectTo: redirectTo(false) },
        })
        if (error) throw error
        if (!data.session) go('login', 'Revisa tu correo y confirma tu cuenta para iniciar sesión.')
        return
      }
      const { error } = await client.auth.signInWithPassword({ email: address, password })
      if (error) throw error
    })
  }

  return <div className="auth">
    <Brand />
    <div className="card">
      <h1>{heading[mode]}</h1>
      {mode === 'forgot' && <p className="muted">Te enviaremos un enlace de recuperación por correo.</p>}
      <form key={mode} onSubmit={submit} noValidate>
        <fieldset className="stack" disabled={busy}>
          {mode === 'register' && <Field label="Nombre"><input className="input" name="name" autoComplete="name" maxLength={100} required /></Field>}
          {mode !== 'reset' && <Field label="Correo">
            <input className="input" type="email" autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} required />
          </Field>}
          {mode !== 'forgot' && <Field label={mode === 'reset' ? 'Nueva contraseña' : 'Contraseña'}>
            <input className="input" name="password" type="password" minLength={8} required
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />
          </Field>}
          {mode === 'reset' && <Field label="Confirmar contraseña">
            <input className="input" name="confirmation" type="password" autoComplete="new-password" minLength={8} required />
          </Field>}
          {error && <p className="feedback error" role="alert">{error}</p>}
          {message && <p className="feedback" role="status">{message}</p>}
          <Button type="submit">{busy ? 'Procesando…' : mode === 'forgot' ? 'Enviar enlace' : mode === 'reset' ? 'Guardar contraseña' : heading[mode]}</Button>
          {mode === 'login' && <>
            <Button tone="secondary" onClick={() => void run(async () => {
              if (!demoEmail || !demoPassword) {
                setError('La cuenta demo aún no está configurada en este entorno.')
                return
              }
              const { error } = await client.auth.signInWithPassword({ email: demoEmail, password: demoPassword })
              if (error) throw error
            })}>Entrar con cuenta demo</Button>
            <div className="between">
              <Button tone="text" onClick={() => go('register')}>Crear cuenta</Button>
              <Button tone="text" onClick={() => go('forgot')}>Olvidé mi contraseña</Button>
            </div>
          </>}
          {(mode === 'register' || mode === 'forgot') && <Button tone="text" onClick={() => go('login')}>Volver a iniciar sesión</Button>}
        </fieldset>
      </form>
    </div>
  </div>
}
