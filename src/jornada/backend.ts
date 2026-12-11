import { createClient } from '@supabase/supabase-js'
import type { Snapshot, Tables } from './model'

const url = import.meta.env.VITE_SUPABASE_URL?.trim()
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()
export const supabase = url && /^https?:\/\/[^\s/]+/.test(url) && key ? createClient(url, key, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
}) : null

export function errorText(error: unknown) {
  const cause = error as { code?: string; status?: number; message?: string } | null
  switch (cause?.code) {
    case 'invalid_credentials': return 'El correo o la contraseña son incorrectos.'
    case 'email_not_confirmed': return 'Confirma tu correo antes de iniciar sesión.'
    case 'user_already_exists':
    case 'email_exists': return 'Ya existe una cuenta con ese correo.'
    case 'weak_password': return 'Elige una contraseña más segura de al menos 8 caracteres.'
    case 'same_password': return 'Elige una contraseña diferente de la anterior.'
    case 'email_address_invalid': return 'Escribe una dirección de correo válida.'
    case 'otp_expired': return 'El enlace venció. Solicita uno nuevo.'
    case 'over_email_send_rate_limit':
    case 'over_request_rate_limit': return 'Hubo demasiados intentos. Espera un momento y vuelve a intentarlo.'
    case '23505': return 'Ya existe un registro con estos datos. Revisa si hay una jornada activa, una meta del mismo periodo o un nombre repetido.'
    case '23503': return 'Uno de los registros relacionados cambió. Actualiza los datos y vuelve a intentarlo.'
    case '23514':
    case '22003': return 'Revisa los valores ingresados y vuelve a intentarlo.'
    case '42501': return 'Tu sesión no tiene permiso para realizar esta acción.'
    case 'PGRST116': return 'El registro cambió o se eliminó en otra sesión. Actualiza los datos y vuelve a intentarlo.'
    case 'PGRST205':
    case '42P01': return 'Falta aplicar la migración de Jornada en Supabase.'
  }
  if (cause?.status === 429) return 'Hubo demasiados intentos. Espera un momento y vuelve a intentarlo.'
  return 'No se pudo completar la acción. Comprueba la conexión y vuelve a intentarlo.'
}

type Table = keyof Tables
type Changes<T extends Table> = Partial<Omit<Tables[T], 'id' | 'user_id' | 'created_at' | 'updated_at'>>
const client = () => {
  if (!supabase) throw new Error('Supabase sin configurar.')
  return supabase
}

async function read<T extends Table>(table: T, userId: string, signal: AbortSignal): Promise<Tables[T][]> {
  const primaryKey = table === 'profiles' ? 'user_id' : 'id'
  const rows: Tables[T][] = []
  let cursor: string | undefined
  while (true) {
    let query = client().from(table).select('*').eq('user_id', userId).order(primaryKey).limit(500).abortSignal(signal)
    if (cursor) query = query.gt(primaryKey, cursor)
    const { data, error } = await query
    if (error) throw error
    if (!data.length) return rows
    rows.push(...data as Tables[T][])
    if (table === 'profiles') return rows
    const next: string = data[data.length - 1][primaryKey]
    if (cursor && next <= cursor) throw new Error('Supabase devolvió una página de datos repetida.')
    cursor = next
  }
}

export function createRepository(userId: string) {
  const owned = (table: Table, row: { id?: string; updated_at: string }) => {
    const id = table === 'profiles' ? userId : row.id
    return { key: table === 'profiles' ? 'user_id' : 'id', id, version: row.updated_at }
  }
  return {
    async load(signal: AbortSignal): Promise<Snapshot> {
      const [profiles, catalog_items, vehicles, goals, movements, shifts, maintenance] = await Promise.all([
        read('profiles', userId, signal), read('catalog_items', userId, signal), read('vehicles', userId, signal),
        read('goals', userId, signal), read('movements', userId, signal), read('shifts', userId, signal),
        read('maintenance', userId, signal),
      ])
      movements.sort((a, b) => Date.parse(b.occurred_at) - Date.parse(a.occurred_at) || a.id.localeCompare(b.id))
      shifts.sort((a, b) => Date.parse(b.started_at) - Date.parse(a.started_at))
      catalog_items.sort((a, b) => a.created_at.localeCompare(b.created_at) || a.name.localeCompare(b.name, 'es'))
      maintenance.sort((a, b) => Number(Boolean(a.completed_at)) - Number(Boolean(b.completed_at)) || a.due_km - b.due_km)
      return { profiles, catalog_items, vehicles, goals, movements, shifts, maintenance }
    },
    async save<T extends Table>(table: T, changes: Changes<T>, previous?: Tables[T]): Promise<Tables[T]> {
      const query = client().from(table)
      const target = previous && owned(table, previous)
      const payload: Record<string, unknown> = { ...changes }
      const operation = target
        ? query.update(payload).eq('user_id', userId).eq(target.key, target.id).eq('updated_at', target.version)
        : query.insert({ ...payload, user_id: userId })
      const { data, error } = await operation.select().single()
      if (error) throw error
      return data as Tables[T]
    },
    async remove<T extends Table>(table: T, row: Tables[T]) {
      const target = owned(table, row)
      const { error } = await client().from(table).delete().eq('user_id', userId)
        .eq(target.key, target.id).eq('updated_at', target.version).select(target.key).single()
      if (error) throw error
    },
  }
}

export type Repository = ReturnType<typeof createRepository>
