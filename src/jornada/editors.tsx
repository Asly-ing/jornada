import { useRef, useState, type FormEvent, type ReactNode } from 'react'
import { errorText, type Repository } from './backend'
import { Button, Field, Sheet } from './ui'
import {
  dateLabel, formDate, goalName, movementLabel, parseFormDate, periods, subtypeLabel, timeLabel,
  type CatalogItem, type CatalogKind, type Goal, type Maintenance, type Movement,
  type MovementType, type Profile, type Shift, type Vehicle,
} from './model'

const intLimit = 2_147_483_647
const value = (data: FormData, key: string) => String(data.get(key) ?? '').trim()
const checked = (data: FormData, key: string) => data.has(key)
const readNumber = (data: FormData, key: string) => Number(data.get(key))
export const catalogTitle: Record<CatalogKind, string> = {
  platform: 'Mis plataformas', income_type: 'Tipos de ingreso', category: 'Categorías de gasto',
}

class FormError extends Error {}

export interface EditorCommon {
  onClose: () => void
  repository: Repository
  done: (message: string) => void
}

function Editor({ title, children, onClose, save, remove, deleteLabel, tone = 'primary' }: {
  title: string; children: ReactNode; onClose: () => void; save: (data: FormData) => Promise<void>
  remove?: () => Promise<void>; deleteLabel?: string; tone?: 'primary' | 'income' | 'expense'
}) {
  const lock = useRef(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [confirm, setConfirm] = useState(false)

  async function run(action: () => Promise<void>) {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    setError('')
    try {
      await action()
    } catch (cause) {
      setError(cause instanceof FormError ? cause.message : errorText(cause))
    } finally {
      lock.current = false
      setBusy(false)
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    void run(() => save(data))
  }

  return <Sheet title={title} onClose={onClose} busy={busy}>
    <form onSubmit={submit}>
      <fieldset className="stack" disabled={busy}>
        {children}
        {error && <p className="feedback error" role="alert">{error}</p>}
        {confirm && remove ? <>
          <p className="feedback error">{deleteLabel ?? '¿Quieres borrar este registro?'}</p>
          <div className="two">
            <Button tone="secondary" onClick={() => setConfirm(false)}>Cancelar</Button>
            <Button tone="danger" onClick={() => void run(remove)}>Confirmar borrado</Button>
          </div>
        </> : <>
          <Button type="submit" tone={tone}>{busy ? 'Guardando…' : 'Guardar'}</Button>
          {remove && <Button tone="danger" onClick={() => setConfirm(true)}>Borrar</Button>}
        </>}
      </fieldset>
    </form>
  </Sheet>
}

function Numeric({ name, label, initial, min = 0 }: {
  name: string; label: string; initial?: number; min?: number
}) {
  return <Field label={label}><input className="input money" name={name} type="number"
    defaultValue={initial} min={min} max={intLimit} step={1} inputMode="numeric" required /></Field>
}

function Text({ name, label, initial, required = false, max = 100 }: {
  name: string; label: string; initial?: string; required?: boolean; max?: number
}) {
  return <Field label={label}><input className="input" name={name} defaultValue={initial} maxLength={max} required={required} /></Field>
}

function Check({ name, label, initial }: { name: string; label: string; initial: boolean }) {
  return <label className="check"><input type="checkbox" name={name} defaultChecked={initial} />{label}</label>
}

function Choices({ items, selected, onSelect, grid = false }: {
  items: CatalogItem[]; selected: string; onSelect: (id: string) => void; grid?: boolean
}) {
  if (!items.length) return null
  return <div className={grid ? 'three' : 'chips'}>
    {items.map(item => <button type="button" key={item.id} aria-pressed={selected === item.id}
      className={'chip' + (grid ? ' category-chip' : '')} onClick={() => onSelect(item.id)}>
      {grid && <span aria-hidden="true">{item.icon || '＋'}</span>}{item.name}
    </button>)}
  </div>
}

export function MovementEditor({ type, movement, catalog, shifts, vehicle, repository, onClose, done }: EditorCommon & {
  type: MovementType; movement?: Movement; catalog: CatalogItem[]; shifts: Shift[]; vehicle?: Vehicle
}) {
  const income = type === 'income'
  const sourceItems = catalog.filter(item => item.kind === (income ? 'platform' : 'category'))
  const incomeTypes = catalog.filter(item => item.kind === 'income_type')
  const [source, setSource] = useState(movement?.source_id ?? '')
  const [subtype, setSubtype] = useState(movement?.income_type_id ?? '')
  const [vehicleCost, setVehicleCost] = useState(Boolean(movement?.vehicle_id))
  const [initialTime] = useState(() => movement?.occurred_at ?? new Date().toISOString())
  const labels = { form: income ? 'Plataforma' : 'Categoría', when: 'Fecha y hora (Colombia)' }
  const active = shifts.find(shift => !shift.ended_at)

  return <Editor title={(movement ? 'Editar ' : 'Registrar ') + (income ? 'ingreso' : 'gasto')}
    onClose={onClose} tone={type}
    save={async data => {
      const sourceItem = sourceItems.find(item => item.id === source)
      const typeItem = incomeTypes.find(item => item.id === subtype)
      const sourceLabel = sourceItem?.name ?? value(data, 'source_label')
      if (!sourceLabel) throw new FormError('Escribe o selecciona ' + (income ? 'una plataforma.' : 'una categoría.'))
      const enteredTime = value(data, 'occurred_at')
      const occurredAt = enteredTime === formDate(initialTime) ? initialTime : parseFormDate(enteredTime)
      if (Date.parse(occurredAt) > Date.now()) throw new FormError('El movimiento debe tener una fecha y hora actual o pasada.')
      const shiftId = value(data, 'shift_id') || null
      const shift = shifts.find(item => item.id === shiftId)
      if (shift && (Date.parse(occurredAt) < Date.parse(shift.started_at)
        || shift.ended_at && Date.parse(occurredAt) > Date.parse(shift.ended_at))) {
        throw new FormError('La fecha del movimiento debe estar dentro de la jornada seleccionada.')
      }
      await repository.save('movements', {
        type, amount: readNumber(data, 'amount'), occurred_at: occurredAt, shift_id: shiftId,
        source_id: sourceItem?.id ?? null, source_label: sourceLabel,
        income_type_id: typeItem?.id ?? null, subtype_label: income ? (typeItem?.name ?? value(data, 'subtype_label')) : '',
        vehicle_id: !income && vehicleCost ? vehicle?.id ?? null : null, note: value(data, 'note'),
      }, movement)
      done(movement ? 'Movimiento actualizado.' : 'Movimiento guardado.')
    }}
    remove={movement && (async () => { await repository.remove('movements', movement); done('Movimiento borrado.') })}>
    <Field label={income ? '¿Cuánto?' : '¿Cuánto gastaste?'}>
      <div className={'amount-field money ' + (income ? 'primary-text' : 'expense-text')}>$
        <input className="input" type="number" name="amount" min={1} max={intLimit} step={1} inputMode="numeric"
          placeholder="0" defaultValue={movement?.amount} required />
      </div>
    </Field>
    <div className="stack">
      <p className="muted">{income ? '¿De dónde?' : 'Categoría'}</p>
      <Choices items={sourceItems} selected={source} grid={!income} onSelect={id => {
        setSource(id === source ? '' : id)
        if (!income && id !== source) setVehicleCost(Boolean(sourceItems.find(item => item.id === id)?.vehicle_cost))
      }} />
      {!source && <Text name="source_label" label={sourceItems.length ? 'Otra ' + labels.form.toLowerCase() : labels.form}
        initial={movement && movementLabel(movement, catalog)} max={60} required />}
    </div>
    {income && <div className="stack">
      {incomeTypes.length > 0 && <p className="muted">Tipo</p>}
      <Choices items={incomeTypes} selected={subtype} onSelect={id => setSubtype(id === subtype ? '' : id)} />
      {!subtype && <Text name="subtype_label" label="Tipo de ingreso (opcional)" initial={movement && subtypeLabel(movement, catalog)} max={60} />}
    </div>}
    <Text name="note" label={income ? 'Descripción (opcional)' : 'Nota (opcional)'} initial={movement?.note} max={500} />
    <Field label={labels.when}><input type="datetime-local" name="occurred_at" className="input" required
      defaultValue={formDate(initialTime)} /></Field>
    {!!shifts.length && <Field label="Jornada">
      <select className="input" name="shift_id" defaultValue={movement ? movement.shift_id ?? '' : active?.id ?? ''}>
        <option value="">Sin jornada</option>
        {shifts.map(shift => <option key={shift.id} value={shift.id}>
          {dateLabel(shift.started_at)} · {timeLabel(shift.started_at)}{shift.ended_at ? '' : ' · Activa'}
        </option>)}
      </select>
    </Field>}
    {!income && vehicle && <label className="check"><input type="checkbox" checked={vehicleCost}
      onChange={event => setVehicleCost(event.target.checked)} />Costo del vehículo</label>}
  </Editor>
}

export function ShiftEditor({ mode, shift, vehicle, odometer, repository, done, onClose, onEnd }: EditorCommon & {
  mode: 'start' | 'edit' | 'finish'; shift?: Shift; vehicle?: Vehicle; odometer?: number; onEnd: (shift: Shift) => void
}) {
  const start = mode === 'start'
  const finish = mode === 'finish'
  return <Editor title={start ? 'Comenzar jornada' : finish ? 'Finalizar jornada' : 'Editar jornada'} onClose={onClose}
    save={async data => {
      const now = new Date().toISOString()
      const startKm = finish ? shift!.start_km : readNumber(data, 'start_km')
      const currentKm = start ? startKm : readNumber(data, 'current_km')
      if (currentKm < startKm || finish && currentKm < shift!.current_km) {
        throw new FormError('El kilometraje debe ser igual o mayor al último registrado para la jornada.')
      }
      const newStart = value(data, 'started_at')
      const newEnd = value(data, 'ended_at')
      const startedAt = start ? now : finish || newStart === formDate(shift!.started_at) ? shift!.started_at : parseFormDate(newStart)
      const endedAt = finish ? now : mode === 'edit' && newEnd
        ? (shift?.ended_at && formDate(shift.ended_at) === newEnd ? shift.ended_at : parseFormDate(newEnd)) : null
      if (Date.parse(startedAt) > Date.parse(now) ||
        endedAt && (Date.parse(endedAt) <= Date.parse(startedAt) || Date.parse(endedAt) > Date.parse(now))) {
        throw new FormError('Verifica que el inicio sea anterior al cierre y que ambas fechas sean actuales o pasadas.')
      }
      const row = await repository.save('shifts', {
        started_at: startedAt, ended_at: endedAt, start_km: startKm, current_km: currentKm,
        vehicle_id: start ? vehicle?.id ?? null : shift!.vehicle_id,
      }, shift)
      done(start ? 'Jornada iniciada.' : finish ? 'Jornada finalizada.' : 'Jornada actualizada.')
      if (finish) onEnd(row)
    }}
    deleteLabel="¿Borrar esta jornada? Sus movimientos seguirán en el historial."
    remove={mode === 'edit' && shift ? async () => { await repository.remove('shifts', shift); done('Jornada borrada.') } : undefined}>
    {start && <p className="muted">Registra el kilometraje actual de tu vehículo.</p>}
    {!finish && <Numeric name="start_km" label="Kilometraje inicial" initial={shift?.start_km ?? odometer} />}
    {!start && <Numeric name="current_km" label={finish || shift?.ended_at ? 'Kilometraje final' : 'Kilometraje actual'}
      initial={shift?.current_km} min={finish ? shift?.current_km : 0} />}
    {mode === 'edit' && shift && <>
      <Field label="Inicio (hora de Colombia)"><input className="input" type="datetime-local" name="started_at"
        defaultValue={formDate(shift.started_at)} required /></Field>
      {shift.ended_at && <Field label="Cierre (hora de Colombia)"><input className="input" type="datetime-local" name="ended_at"
        defaultValue={formDate(shift.ended_at)} required /></Field>}
    </>}
  </Editor>
}

export function CatalogEditor({ kind, item, repository, onClose, done }: EditorCommon & { kind: CatalogKind; item?: CatalogItem }) {
  return <Editor title={item ? 'Editar opción' : 'Agregar opción'} onClose={onClose}
    save={async data => {
      const name = value(data, 'name')
      if (!name) throw new FormError('Escribe un nombre.')
      await repository.save('catalog_items', {
        kind, name, icon: value(data, 'icon'), vehicle_cost: kind === 'category' && checked(data, 'vehicle_cost'),
      }, item)
      done('Opción guardada.')
    }}
    deleteLabel="¿Borrar esta opción? Los movimientos conservarán su descripción."
    remove={item && (async () => { await repository.remove('catalog_items', item); done('Opción borrada.') })}>
    <Text name="name" label="Nombre" initial={item?.name} max={60} required />
    {kind !== 'income_type' && <Text name="icon" label="Emoji (opcional)" initial={item?.icon} max={16} />}
    {kind === 'category' && <Check name="vehicle_cost" label="Marcar como costo del vehículo al registrar" initial={item?.vehicle_cost ?? false} />}
  </Editor>
}

export function GoalEditor({ goal, goals, repository, onClose, done }: EditorCommon & { goal?: Goal; goals: Goal[] }) {
  return <Editor title={goal ? 'Editar meta' : 'Crear meta'} onClose={onClose}
    save={async data => {
      const period = value(data, 'period') as Goal['period']
      await repository.save('goals', { period, amount: readNumber(data, 'amount') }, goal)
      done('Meta guardada.')
    }}
    remove={goal && (async () => { await repository.remove('goals', goal); done('Meta borrada.') })}>
    <Field label="Periodo"><select className="input" name="period" defaultValue={goal?.period} required>
      {periods.filter(period => goal?.period === period || !goals.some(item => item.period === period))
        .map(period => <option key={period} value={period}>{goalName[period]}</option>)}
    </select></Field>
    <Numeric name="amount" label="Meta de ganancia (COP)" initial={goal?.amount} min={1} />
  </Editor>
}

export function VehicleEditor({ vehicle, repository, onClose, done }: EditorCommon & { vehicle?: Vehicle }) {
  return <Editor title={vehicle ? 'Editar vehículo' : 'Agregar vehículo'} onClose={onClose}
    save={async data => {
      const name = value(data, 'name')
      if (!name) throw new FormError('Escribe el nombre del vehículo.')
      await repository.save('vehicles', {
        name, plate: value(data, 'plate').toUpperCase(), odometer: readNumber(data, 'odometer'),
      }, vehicle)
      done('Vehículo guardado.')
    }}
    deleteLabel="¿Borrar el vehículo y sus mantenimientos? Las jornadas y los movimientos se conservarán."
    remove={vehicle && (async () => { await repository.remove('vehicles', vehicle); done('Vehículo borrado.') })}>
    <Text name="name" label="Nombre o modelo" initial={vehicle?.name} required />
    <Text name="plate" label="Placa (opcional)" initial={vehicle?.plate} max={16} />
    <Numeric name="odometer" label="Kilometraje de referencia" initial={vehicle?.odometer} />
  </Editor>
}

export function MaintenanceEditor({ item, vehicle, repository, onClose, done }: EditorCommon & {
  item?: Maintenance; vehicle: Vehicle
}) {
  return <Editor title={item ? 'Editar mantenimiento' : 'Agregar mantenimiento'} onClose={onClose}
    save={async data => {
      const name = value(data, 'name')
      if (!name) throw new FormError('Escribe qué mantenimiento necesita tu vehículo.')
      await repository.save('maintenance', {
        name, due_km: readNumber(data, 'due_km'), vehicle_id: vehicle.id,
        completed_at: checked(data, 'completed') ? item?.completed_at ?? new Date().toISOString() : null,
      }, item)
      done('Mantenimiento guardado.')
    }}
    remove={item && (async () => { await repository.remove('maintenance', item); done('Mantenimiento borrado.') })}>
    <Text name="name" label="Mantenimiento" initial={item?.name} required />
    <Numeric name="due_km" label="Kilometraje programado" initial={item?.due_km} />
    <Check name="completed" label="Ya se realizó" initial={Boolean(item?.completed_at)} />
  </Editor>
}

export function ProfileEditor({ profile, name, email, mode, repository, onClose, done }: EditorCommon & {
  profile?: Profile; name: string; email: string; mode: 'info' | 'notifications' | 'settings'
}) {
  const title = mode === 'info' ? 'Mi información' : mode === 'notifications' ? 'Notificaciones' : 'Configuración'
  return <Editor title={title} onClose={onClose}
    save={async data => {
      const displayName = mode === 'info' ? value(data, 'name') : name
      if (!displayName) throw new FormError('Escribe tu nombre.')
      const changes = mode === 'info'
        ? { name: displayName, phone: value(data, 'phone'), city: value(data, 'city'), occupation: value(data, 'occupation') }
        : mode === 'notifications'
          ? { goal_alerts: checked(data, 'goal_alerts'), maintenance_alerts: checked(data, 'maintenance_alerts') }
          : { show_insights: checked(data, 'show_insights') }
      await repository.save('profiles', { name: displayName, ...changes }, profile)
      done('Perfil guardado.')
    }}
    deleteLabel="¿Borrar la información y las preferencias de perfil? Podrás seguir iniciando sesión."
    remove={mode === 'info' && profile ? async () => { await repository.remove('profiles', profile); done('Información de perfil borrada.') } : undefined}>
    {mode === 'info' && <>
      <Text name="name" label="Nombre" initial={name} required />
      <Field label="Correo de acceso"><input className="input" value={email} readOnly /></Field>
      <Text name="occupation" label="Ocupación" initial={profile?.occupation} />
      <Text name="city" label="Ciudad" initial={profile?.city} />
      <Text name="phone" label="Teléfono" initial={profile?.phone} max={40} />
    </>}
    {mode === 'notifications' && <>
      <p className="muted">Los avisos aparecen dentro de Jornada.</p>
      <Check name="goal_alerts" label="Avisarme cuando alcance una meta" initial={profile?.goal_alerts ?? true} />
      <Check name="maintenance_alerts" label="Avisarme al llegar al kilometraje de mantenimiento" initial={profile?.maintenance_alerts ?? true} />
    </>}
    {mode === 'settings' && <>
      <p className="muted">Español · Pesos colombianos (COP) · Hora de Colombia</p>
      <Check name="show_insights" label="Mostrar Jornada Insights" initial={profile?.show_insights ?? true} />
    </>}
  </Editor>
}
