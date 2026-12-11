import { createClient } from '@supabase/supabase-js'

async function seedDemo() {
  const { VITE_SUPABASE_URL: url, SUPABASE_ADMIN_KEY: key, VITE_DEMO_PASSWORD: password } = process.env
  const email = process.env.VITE_DEMO_EMAIL?.trim().toLowerCase()
  if (!url || !key || !password || password.length < 8 || email !== 'demo@jornada.app') {
    throw new Error('Configura la URL, la clave administrativa y las credenciales de demo en .env.local.')
  }

  const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
  const attributes = {
    email, password, email_confirm: true,
    user_metadata: { name: 'Usuario Demo' },
    app_metadata: { jornada_demo: true },
  }

  let account
  for (let page = 1; !account; page += 1) {
    const { data, error } = await client.auth.admin.listUsers({ page, perPage: 100 })
    if (error) throw error
    account = data.users.find(user => user.email?.toLowerCase() === email)
    if (!data.nextPage) break
  }

  if (account) {
    if (account.app_metadata.jornada_demo !== true) {
      throw new Error('Ese correo ya existe y no pertenece a la cuenta demo administrada.')
    }
    const { error } = await client.auth.admin.updateUserById(account.id, attributes)
    if (error) throw error
  } else {
    const { data, error } = await client.auth.admin.createUser(attributes)
    if (error) throw error
    account = data.user
  }

  const { error } = await client.rpc('jornada_seed_demo', { demo_user: account.id })
  if (error) throw error
  console.log('Cuenta demo confirmada y datos restaurados.')
}

seedDemo().catch(error => {
  console.error(error.message)
  process.exitCode = 1
})
