export type Period = 'dia' | 'semana' | 'mes'
export type MovementType = 'income' | 'expense'
export type CatalogKind = 'platform' | 'income_type' | 'category'

interface Owned {
  user_id: string
  created_at: string
  updated_at: string
}

export interface Profile extends Owned {
  name: string
  occupation: string
  phone: string
  city: string
  goal_alerts: boolean
  maintenance_alerts: boolean
  show_insights: boolean
}

interface Entry extends Owned {
  id: string
}

export interface Movement extends Entry {
  type: MovementType
  amount: number
  occurred_at: string
  shift_id: string | null
  vehicle_id: string | null
  source_id: string | null
  source_label: string
  income_type_id: string | null
  subtype_label: string
  note: string
}

export interface CatalogItem extends Entry {
  kind: CatalogKind
  name: string
  icon: string
  vehicle_cost: boolean
}

export interface Shift extends Entry {
  started_at: string
  ended_at: string | null
  vehicle_id: string | null
  start_km: number
  current_km: number
}

export interface Goal extends Entry {
  period: Period
  amount: number
}

export interface Vehicle extends Entry {
  name: string
  plate: string
  odometer: number
}

export interface Maintenance extends Entry {
  vehicle_id: string
  name: string
  due_km: number
  completed_at: string | null
}

export interface Tables {
  profiles: Profile
  catalog_items: CatalogItem
  vehicles: Vehicle
  goals: Goal
  movements: Movement
  shifts: Shift
  maintenance: Maintenance
}

export type Snapshot = { [T in keyof Tables]: Tables[T][] }
export const periods: Period[] = ['dia', 'semana', 'mes']
export const periodName: Record<Period, string> = { dia: 'Día', semana: 'Semana', mes: 'Mes' }
export const goalName: Record<Period, string> = { dia: 'Diaria', semana: 'Semanal', mes: 'Mensual' }

const zone = 'America/Bogota'
const dayMs = 86_400_000
const numbers = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 0 })
const dayFormat = new Intl.DateTimeFormat('sv-SE', { timeZone: zone, dateStyle: 'short' })
const dateFormat = new Intl.DateTimeFormat('es-CO', { timeZone: zone, dateStyle: 'medium' })
const timeFormat = new Intl.DateTimeFormat('es-CO', { timeZone: zone, hour: 'numeric', minute: '2-digit', hour12: true })
const localTime = new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })

export const number = (value: number) => numbers.format(value)
export const money = (value: number) => value < 0 ? '-$' + number(-value) : '$' + number(value)
export const dayKey = (date: string | number | Date) => dayFormat.format(new Date(date))
export const dayStart = (key: string) => Date.parse(key + 'T00:00:00-05:00')
export const timeLabel = (date: string | number) => timeFormat.format(new Date(date))
export const dateLabel = (date: string | number) => dateFormat.format(new Date(date))
export const formDate = (date: string | number) => dayKey(date) + 'T' + localTime.format(new Date(date))
export const parseFormDate = (value: string) => new Date(value + '-05:00').toISOString()

export function groupLabel(key: string, now: number) {
  if (key === dayKey(now)) return 'Hoy'
  if (key === dayKey(now - dayMs)) return 'Ayer'
  return dateLabel(dayStart(key))
}

export function periodBounds(period: Period, now: number) {
  const day = dayStart(dayKey(now))
  const weekday = new Date(day - 5 * 3600_000).getUTCDay()
  if (period === 'semana') {
    const start = day - ((weekday + 6) % 7) * dayMs
    return { start, end: start + 7 * dayMs }
  }
  if (period === 'mes') {
    const [year, month] = dayKey(now).split('-').map(Number)
    return { start: Date.UTC(year, month - 1, 1, 5), end: Date.UTC(year, month, 1, 5) }
  }
  return { start: day, end: day + dayMs }
}

export function inPeriod(movements: Movement[], period: Period, now: number) {
  const { start } = periodBounds(period, now)
  return movements.filter(movement => {
    const occurred = Date.parse(movement.occurred_at)
    return occurred >= start && occurred <= now
  })
}

export function totals(items: Movement[]) {
  let income = 0
  let expense = 0
  for (const item of items) {
    if (item.type === 'income') income += item.amount
    else expense += item.amount
  }
  return { income, expense, net: income - expense }
}

export function movementLabel(movement: Movement, catalog: CatalogItem[]) {
  return catalog.find(item => item.id === movement.source_id)?.name ?? movement.source_label
}

export function subtypeLabel(movement: Movement, catalog: CatalogItem[]) {
  return catalog.find(item => item.id === movement.income_type_id)?.name ?? movement.subtype_label
}

export function chartSeries(items: Movement[], period: Period, now: number) {
  const { start } = periodBounds(period, now)
  const bucket = period === 'dia' ? 3600_000 : period === 'semana' ? dayMs : 7 * dayMs
  const values = Array.from({ length: Math.floor((now - start) / bucket) + 1 }, () => 0)
  for (const item of items) {
    const index = Math.floor((Date.parse(item.occurred_at) - start) / bucket)
    if (index >= 0 && index < values.length) values[index] += item.type === 'income' ? item.amount : -item.amount
  }
  return values.map((v, index) => {
    const date = start + index * bucket
    const h = period === 'dia' ? timeLabel(date).replace(':00', '')
      : period === 'semana' ? new Intl.DateTimeFormat('es-CO', { timeZone: zone, weekday: 'short' }).format(date)
      : 'S' + (index + 1)
    return { h, v }
  })
}

export function cumulative(items: Movement[]) {
  let value = 0
  const ordered = [...items].sort((a, b) => Date.parse(a.occurred_at) - Date.parse(b.occurred_at))
  return [{ v: 0 }, ...ordered.map(item => ({ v: value += item.type === 'income' ? item.amount : -item.amount }))]
}

export function bySource(items: Movement[], catalog: CatalogItem[]) {
  const amounts = new Map<string, number>()
  for (const item of items) {
    const name = movementLabel(item, catalog)
    amounts.set(name, (amounts.get(name) ?? 0) + item.amount)
  }
  return Array.from(amounts, ([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value)
}

export function workInPeriod(shifts: Shift[], period: Period, now: number) {
  const { start } = periodBounds(period, now)
  let ms = 0
  let km = 0
  for (const shift of shifts) {
    const from = Date.parse(shift.started_at)
    const until = shift.ended_at ? Date.parse(shift.ended_at) : now
    const overlap = Math.max(0, Math.min(until, now) - Math.max(from, start))
    if (overlap > 0) {
      ms += overlap
      km += (shift.current_km - shift.start_km) * overlap / (until - from)
    }
  }
  return { hours: ms / 3600_000, km }
}

export function vehicleKm(vehicle: Vehicle, shifts: Shift[]) {
  return shifts.reduce((km, shift) => shift.vehicle_id === vehicle.id ? Math.max(km, shift.current_km) : km, vehicle.odometer)
}

export function progress(net: number, target: number) {
  return net >= target ? 100 : Math.max(0, Math.floor(net / target * 100))
}

export function weeklyAdvice(movements: Movement[], goal: Goal | undefined, now: number) {
  if (!goal) return 'Crea una meta semanal para comparar tu avance con un objetivo.'
  const current = totals(inPeriod(movements, 'semana', now)).net
  if (current >= goal.amount) return 'Alcanzaste tu meta semanal de ' + money(goal.amount) + '.'
  const { end } = periodBounds('semana', now)
  const remainingDays = Math.max(1, Math.ceil((end - dayStart(dayKey(now))) / dayMs))
  return 'Para alcanzar tu meta semanal, te faltan ' + money(goal.amount - current) +
    '. Eso equivale a ' + money((goal.amount - current) / remainingDays) + ' por día hasta el domingo.'
}
