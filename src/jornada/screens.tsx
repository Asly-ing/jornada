import { lazy, Suspense, useState } from 'react'
import {
  bySource, chartSeries, dateLabel, dayKey, goalName, groupLabel, inPeriod, money, movementLabel, number,
  periodName, periods, progress, subtypeLabel, timeLabel, totals, vehicleKm, weeklyAdvice, workInPeriod,
  type CatalogItem, type Goal, type Maintenance, type Movement, type MovementType, type Period,
  type Profile, type Shift, type Snapshot, type Vehicle,
} from './model'
import { Brand, Button, Empty, ProgressRing, Sheet, Sparkline, Stat } from './ui'

const ProfitChart = lazy(() => import('./charts').then(module => ({ default: module.ProfitChart })))
const ExpenseChart = lazy(() => import('./charts').then(module => ({ default: module.ExpenseChart })))

type OpenMovement = (type: MovementType, item?: Movement) => void

function QuickActions({ open }: { open: OpenMovement }) {
  return <div className="two">
    <button className="quick inline income" onClick={() => open('income')}>
      <span className="quick-icon" aria-hidden="true">+</span><span>Ingreso<span className="muted small block">Agregar</span></span>
    </button>
    <button className="quick inline expense" onClick={() => open('expense')}>
      <span className="quick-icon" aria-hidden="true">−</span><span>Gasto<span className="muted small block">Agregar</span></span>
    </button>
  </div>
}

function MovementRow({ movement, catalog, open, recent = false }: {
  movement: Movement; catalog: CatalogItem[]; open: OpenMovement; recent?: boolean
}) {
  const { type } = movement
  const icon = catalog.find(item => item.id === movement.source_id)?.icon
  const detail = [subtypeLabel(movement, catalog), movement.note, timeLabel(movement.occurred_at)].filter(Boolean).join(' · ')
  return <button className="row" onClick={() => open(type, movement)} title="Editar movimiento">
    <span className={'row-icon ' + type} aria-hidden="true">{(!recent && icon) || (type === 'income' ? '↑' : '↓')}</span>
    <span className="row-main"><strong>{movementLabel(movement, catalog)}</strong><span className="muted small block">{detail}</span></span>
    <strong className={'row-value money ' + type + '-text'}>{type === 'income' ? '+' : '−'}{money(movement.amount)}</strong>
  </button>
}

export function HomeScreen({ data, name, now, openMovement, onProfile, onStart, onFinish, onEditShift,
  onSummary, onHistory, onVehicle, onGoals }: {
  data: Snapshot; name: string; now: number; openMovement: OpenMovement; onProfile: () => void
  onStart: () => void; onFinish: (shift: Shift) => void; onEditShift: (shift: Shift) => void
  onSummary: (shift: Shift) => void; onHistory: () => void; onVehicle: () => void; onGoals: () => void
}) {
  const today = inPeriod(data.movements, 'dia', now)
  const yesterday = data.movements.filter(item => dayKey(item.occurred_at) === dayKey(now - 86_400_000))
  const { income, expense, net } = totals(today)
  const yesterdayNet = totals(yesterday).net
  const change = today.length && yesterdayNet !== 0 ? Math.round(100 * (net - yesterdayNet) / Math.abs(yesterdayNet)) : null
  const daily = data.goals.find(goal => goal.period === 'dia')
  const percent = daily ? progress(net, daily.amount) : 0
  const active = data.shifts.find(shift => !shift.ended_at)
  const last = data.shifts.find(shift => shift.ended_at && dayKey(shift.ended_at) === dayKey(now))
  const vehicle = data.vehicles[0]
  const reminders = vehicle && data.profiles[0]?.maintenance_alerts !== false
    ? data.maintenance.filter(item => !item.completed_at && item.due_km <= vehicleKm(vehicle, data.shifts)) : []

  return <section className="screen home-screen animate-fade-in">
    <div className="home-brand"><Brand /></div>
    <header className="page-heading home-heading between">
      <div className="wrap-text"><h1>Hola, {name} 👋</h1><p className="muted">Así va tu jornada</p></div>
      <button className="avatar cursor-pointer" aria-label="Abrir perfil" onClick={onProfile}>{name[0]?.toUpperCase()}</button>
    </header>
    <div className="card hero-card">
      <div className="between"><p className="eyebrow">Ganancia de hoy</p>
        {change !== null && <span className={'pill ' + (change >= 0 ? 'income' : 'expense')}>
          {change >= 0 ? '+' : ''}{change}% vs ayer
        </span>}
      </div>
      <p className="hero-value money animate-count" key={net}>{money(net)}</p>
      {today.length ? <Sparkline items={today} /> : <p className="muted">Aún no tienes movimientos de hoy.</p>}
      <div className="three home-stats mt-3">
        <Stat label="INGRESOS" value={money(income)} color="income-text" />
        <Stat label="GASTOS" value={money(expense)} color="expense-text" />
        <Stat label="NETO" value={money(net)} color="primary-text" />
      </div>
    </div>
    <div className="card home-goal">
      {daily ? <div className="inline">
        <ProgressRing percent={percent} />
        <div className="grow min-w-0">
          <p className="muted">Meta diaria</p>
          <p className="money strong">{money(net)} <span className="muted">/ {money(daily.amount)}</span></p>
          {percent < 100 && <p className="small warning-text strong">Faltan {money(daily.amount - net)}</p>}
          {percent === 100 && data.profiles[0]?.goal_alerts !== false &&
            <p className="small income-text strong">🎉 ¡Meta alcanzada!</p>}
        </div>
      </div> : <div className="between">
        <div><p className="section-title mb-0!">Meta diaria</p><p className="muted small">Aún no has creado una meta.</p></div>
        <Button tone="text" onClick={onGoals}>Crear meta</Button>
      </div>}
    </div>
    <div className="card home-shift">
      <div className="between"><h2 className="section-title mb-0!">Tu jornada</h2><Button tone="text" onClick={onHistory}>Historial</Button></div>
      {active ? <div className="stack">
        <p className="income-text strong text-[13px]">● Jornada activa</p>
        <div className="three">
          <Stat label="Inicio" value={timeLabel(active.started_at)} />
          <Stat label="Km inicial" value={number(active.start_km)} />
          <Stat label="Km recorridos" value={number(active.current_km - active.start_km) + ' km'} />
        </div>
        <div className="two">
          <Button tone="secondary" onClick={() => onEditShift(active)}>Actualizar km</Button>
          <Button tone="danger" onClick={() => onFinish(active)}>Finalizar jornada</Button>
        </div>
      </div> : <div className="empty">
        <span className="text-3xl" aria-hidden="true">{last ? '🎉' : '🛵'}</span>
        <p className="strong">{last ? 'Jornada finalizada' : '¿Listo para trabajar?'}</p>
        {last ? <Button tone="text" onClick={() => onSummary(last)}>Ver resumen</Button>
          : <p className="muted">Registra tu kilometraje inicial y empieza.</p>}
        <Button onClick={onStart}>Comenzar jornada</Button>
      </div>}
    </div>
    <section className="home-quick"><h2 className="section-title">Registrar movimiento</h2><QuickActions open={openMovement} /></section>
    <section className="home-recent">
      <h2 className="section-title">Últimos movimientos</h2>
      <div className="card flush">
        {data.movements.length ? data.movements.slice(0, 4).map(item =>
          <MovementRow key={item.id} movement={item} catalog={data.catalog_items} open={openMovement} recent />)
          : <Empty title="Aún no tienes movimientos" action="Registrar primer ingreso" onAction={() => openMovement('income')}>
            Tus registros aparecerán aquí.
          </Empty>}
      </div>
    </section>
    <div className="card between home-vehicle">
      <div className="wrap-text"><p className="strong text-[13px]">Mi vehículo</p>
        <p className="muted small">{reminders.length ? 'Tienes mantenimiento pendiente por kilometraje.' : vehicle?.name ?? 'Aún no tienes un vehículo.'}</p>
      </div>
      <Button tone="text" onClick={onVehicle}>{vehicle ? 'Ver vehículo' : 'Agregar vehículo'}</Button>
    </div>
  </section>
}

export function MovementsScreen({ data, now, openMovement }: { data: Snapshot; now: number; openMovement: OpenMovement }) {
  const [filter, setFilter] = useState<MovementType | 'all'>('all')
  const [search, setSearch] = useState('')
  const normalize = (text: string) => text.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '')
  const groups = new Map<string, Movement[]>()

  for (const movement of data.movements) {
    if (filter !== 'all' && filter !== movement.type) continue
    const terms = [movementLabel(movement, data.catalog_items), subtypeLabel(movement, data.catalog_items), movement.note]
    if (!terms.some(term => normalize(term).includes(normalize(search.trim())))) continue
    const key = dayKey(movement.occurred_at)
    const list = groups.get(key) ?? []
    list.push(movement)
    groups.set(key, list)
  }

  return <section className="screen movements-screen animate-fade-in">
    <header className="page-heading"><h1>Movimientos</h1></header>
    <div className="movements-controls">
      <input className="input input-white" type="search" aria-label="Buscar movimiento" placeholder="Buscar movimiento…" value={search}
        onChange={event => setSearch(event.target.value)} />
      <div className="segmented" aria-label="Tipo de movimiento">
        <button className="chip" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>Todos</button>
        <button className="chip" aria-pressed={filter === 'income'} onClick={() => setFilter('income')}>Ingresos</button>
        <button className="chip" aria-pressed={filter === 'expense'} onClick={() => setFilter('expense')}>Gastos</button>
      </div>
    </div>
    {!groups.size && (data.movements.length
      ? <div className="card"><Empty title="Sin resultados">Intenta con otro filtro o término de búsqueda.</Empty></div>
      : <><div className="card"><Empty title="Aún no tienes movimientos">Registra un ingreso o un gasto para empezar.</Empty></div>
        <QuickActions open={openMovement} /></>)}
    {Array.from(groups, ([date, items]) => {
      const { income, expense } = totals(items)
      return <section className="stack" key={date}>
        <div className="between">
          <h2 className="eyebrow">{groupLabel(date, now)}</h2>
          <span className="inline small strong">
            {income > 0 && <span className="income-text">+{money(income)}</span>}
            {expense > 0 && <span className="expense-text">−{money(expense)}</span>}
          </span>
        </div>
        <div className="card flush">{items.map(item => <MovementRow key={item.id} movement={item} catalog={data.catalog_items} open={openMovement} />)}</div>
      </section>
    })}
  </section>
}

const pieColors = ['#6C5CE7', '#8B7CF8', '#A78BFA', '#C4B5FD', '#DDD6FE']

export function AnalyticsScreen({ data, now, openMovement }: { data: Snapshot; now: number; openMovement: OpenMovement }) {
  const [period, setPeriod] = useState<Period>('semana')
  const movements = inPeriod(data.movements, period, now)
  const { income, expense, net } = totals(movements)
  const chart = chartSeries(movements, period, now)
  const expenses = bySource(movements.filter(item => item.type === 'expense'), data.catalog_items)
  const platforms = bySource(movements.filter(item => item.type === 'income'), data.catalog_items)
  const { hours, km } = workInPeriod(data.shifts, period, now)
  const currentDay = dayKey(now)
  const previousExpenses = new Map<string, number>()
  for (const movement of data.movements) {
    const day = dayKey(movement.occurred_at)
    if (movement.type === 'expense' && day < currentDay && day >= dayKey(now - 7 * 86_400_000)) {
      previousExpenses.set(day, (previousExpenses.get(day) ?? 0) + movement.amount)
    }
  }
  const averageDailyExpense = Array.from(previousExpenses.values()).reduce((sum, amount) => sum + amount, 0) / previousExpenses.size
  const todayExpense = totals(inPeriod(data.movements, 'dia', now)).expense

  return <section className="screen analysis-screen animate-fade-in">
    <header className="page-heading analysis-heading">
      <h1>Tu rendimiento</h1>
      <div className="segmented" aria-label="Periodo">
        {periods.map(item => <button key={item} className="chip" aria-pressed={item === period} onClick={() => setPeriod(item)}>{periodName[item]}</button>)}
      </div>
    </header>
    {!movements.length ? <div className="card analysis-empty"><Empty
      title={data.movements.length ? 'Aún no tienes datos de este periodo' : 'Aún no tienes datos para analizar'}
      action="Registrar ingreso" onAction={() => openMovement('income')}>Los gráficos se calculan con tus ingresos y gastos.</Empty></div> : <>
      <div className="card analysis-profit" key={period}>
        <p className="muted">Ganancia</p>
        <p className="money text-[22px] font-extrabold mb-3">{money(net)}</p>
        <div className="profit-chart">
          <Suspense fallback={null}><ProfitChart points={chart} period={period} /></Suspense>
        </div>
      </div>
      <div className="three analysis-totals">
        <Stat label="Ingresos" value={money(income)} color="income-text" />
        <Stat label="Gastos" value={money(expense)} color="expense-text" />
        <Stat label="Ganancia" value={money(net)} color="primary-text" />
      </div>
      <section className="card analysis-expenses">
        <h2 className="section-title">¿Dónde se fue tu dinero?</h2>
        {expenses.length ? <div className="inline">
          <div className="expense-chart"><Suspense fallback={null}>
            <ExpenseChart expenses={expenses} colors={pieColors} />
          </Suspense></div>
          <div className="grow min-w-0 grid gap-1">
            {expenses.map((item, index) => <div className="between small" key={item.name}>
              <span className="inline wrap-text"><span className="w-2 h-2 rounded-xs shrink-0" style={{ background: pieColors[index % pieColors.length] }} />
                {item.name}</span><strong>{number(100 * item.value / expense)}%</strong>
            </div>)}
          </div>
        </div> : <p className="muted">Aún no hay gastos en este periodo.</p>}
      </section>
      <section className="card stack analysis-platforms">
        <h2 className="section-title mb-0!">¿Qué plataforma te genera más?</h2>
        {platforms.length ? platforms.map(item => <div key={item.name} className="wrap-text">
          <div className="between"><strong className="text-[13px]">{item.name}</strong><strong className="money primary-text text-[13px]">{money(item.value)}</strong></div>
          <div className="bar-track"><div style={{ width: (100 * item.value / platforms[0].value) + '%' }} /></div>
        </div>) : <p className="muted">Aún no hay ingresos en este periodo.</p>}
      </section>
      <section className="card analysis-performance">
        <h2 className="section-title">Rendimiento</h2>
        <div className="three">
          <Stat label="Por hora" value={hours > 0 ? money(net / hours) : '—'} />
          <Stat label="Por km" value={km > 0 ? money(net / km) : '—'} />
          <Stat label="Gasto/km" value={km > 0 ? money(expense / km) : '—'} />
        </div>
        {(!hours || !km) && <p className="muted small mt-2">Registra el tiempo y el kilometraje de tus jornadas para calcular estas métricas.</p>}
      </section>
      {data.profiles[0]?.show_insights !== false && <section className="card insights stack analysis-insights">
        <h2 className="section-title mb-0!">✨ Jornada Insights</h2>
        <div className="insight"><strong>{period === 'dia' ? 'Resumen de hoy' : 'Resumen del periodo'}</strong>
          <p>Generaste {money(income)} y gastaste {money(expense)}. Tu ganancia fue {money(net)}.
            {expenses.length > 0 && ' ' + expenses[0].name + ' representa el ' + number(expenses[0].value / expense * 100) + '% de tus gastos.'}</p>
        </div>
        {previousExpenses.size >= 2 && todayExpense > averageDailyExpense && <div className="insight">
          <strong>Gastos de hoy</strong><p>Gastaste {money(todayExpense - averageDailyExpense)} por encima de tu promedio de los días con gastos de la última semana.</p>
        </div>}
        <div className="insight"><strong>💡 Consejo</strong><p>{weeklyAdvice(data.movements, data.goals.find(goal => goal.period === 'semana'), now)}</p></div>
      </section>}
    </>}
  </section>
}

export function MenuRow({ icon, title, subtitle, onClick }: { icon: string; title: string; subtitle?: string; onClick: () => void }) {
  return <button className="row" onClick={onClick}>
    <span className="row-icon" aria-hidden="true">{icon}</span>
    <span className="row-main"><strong>{title}</strong>{subtitle && <span className="muted small block">{subtitle}</span>}</span>
    <span className="muted" aria-hidden="true">›</span>
  </button>
}

export function ProfileScreen({ data, name, now, onMenu, signOut, busy }: {
  data: Snapshot; name: string; now: number; onMenu: (section: ProfileSection) => void; signOut: () => void; busy: boolean
}) {
  const profile = data.profiles[0]
  const platforms = data.catalog_items.filter(item => item.kind === 'platform')
  const vehicle = data.vehicles[0]
  return <section className="screen profile-screen animate-fade-in">
    <div className="card stack profile-summary">
      <div className="inline"><div className="avatar avatar-large" aria-hidden="true">{name[0]?.toUpperCase()}</div>
        <div className="wrap-text"><h1>{name}</h1>
          {profile?.occupation && <p className="muted">{profile.occupation}</p>}
          <div className="chips mt-1">{platforms.map(item => <span key={item.id} className="pill">{item.name}</span>)}</div>
        </div>
      </div>
      <h2 className="section-title mb-0!">Mis metas</h2>
      {data.goals.length ? <div className="three">{periods.map(period => {
        const goal = data.goals.find(item => item.period === period)
        if (!goal) return null
        return <button key={goal.id} className="stat justify-items-center cursor-pointer" onClick={() => onMenu('goals')}>
          <ProgressRing percent={progress(totals(inPeriod(data.movements, period, now)).net, goal.amount)} size={48} />
          <span className="stat-label">{goalName[period]}</span><strong className="money small">{money(goal.amount)}</strong>
        </button>
      })}</div> : <p className="muted">Aún no tienes metas.</p>}
    </div>
    <div className="card flush profile-options">
      <MenuRow icon="👤" title="Mi información" subtitle="Nombre, teléfono, ciudad" onClick={() => onMenu('info')} />
      <MenuRow icon="📱" title="Mis plataformas" subtitle={platforms.map(item => item.name).join(', ') || 'Agregar plataformas'} onClick={() => onMenu('platform')} />
      <MenuRow icon="🛵" title="Mi vehículo" subtitle={vehicle ? [vehicle.name, vehicle.plate].filter(Boolean).join(' · ') : 'Agregar vehículo'} onClick={() => onMenu('vehicle')} />
      <MenuRow icon="🎯" title="Mis metas" subtitle="Diaria, semanal, mensual" onClick={() => onMenu('goals')} />
      <MenuRow icon="📂" title="Categorías" subtitle="Gastos y tipos de ingreso" onClick={() => onMenu('category')} />
      <MenuRow icon="🔔" title="Notificaciones" subtitle="Recordatorios y alertas en la app" onClick={() => onMenu('notifications')} />
      <MenuRow icon="📤" title="Exportar datos" subtitle="Movimientos en CSV o PDF" onClick={() => onMenu('export')} />
      <MenuRow icon="⚙️" title="Configuración" subtitle="Preferencias de análisis" onClick={() => onMenu('settings')} />
    </div>
    <Button className="profile-signout" tone="danger" onClick={signOut} disabled={busy}>{busy ? 'Cerrando sesión…' : 'Cerrar sesión'}</Button>
  </section>
}

export type ProfileSection = 'info' | 'platform' | 'vehicle' | 'goals' | 'category' | 'notifications' | 'export' | 'settings'

export function SubScreen({ title, onBack, children, className = '' }: {
  title: string; onBack: () => void; children: React.ReactNode; className?: string
}) {
  return <section className={'screen detail-screen animate-fade-in ' + className}>
    <header className="page-heading inline"><button className="icon-button" onClick={onBack} aria-label="Volver">‹</button><h1>{title}</h1></header>
    {children}
  </section>
}

export function VehicleScreen({ data, onBack, onVehicle, onMaintenance }: {
  data: Snapshot; onBack: () => void; onVehicle: (vehicle?: Vehicle) => void; onMaintenance: (item?: Maintenance) => void
}) {
  const vehicle = data.vehicles[0]
  if (!vehicle) return <SubScreen title="Mi vehículo" onBack={onBack}>
    <div className="card"><Empty title="Aún no tienes un vehículo" action="Agregar vehículo" onAction={() => onVehicle()}>
      Registra tu vehículo para ver sus costos y mantenimientos.
    </Empty></div>
  </SubScreen>
  const km = vehicleKm(vehicle, data.shifts)
  const distance = data.shifts.filter(shift => shift.vehicle_id === vehicle.id)
    .reduce((sum, shift) => sum + shift.current_km - shift.start_km, 0)
  const costs = data.movements.filter(item => item.vehicle_id === vehicle.id && item.type === 'expense')
  const { expense } = totals(costs)
  return <SubScreen title="Mi vehículo" onBack={onBack} className="vehicle-screen">
    <div className="card vehicle-hero">
      <div className="between"><span className="text-5xl" aria-hidden="true">🛵</span>
        <Button tone="secondary" onClick={() => onVehicle(vehicle)}>Editar vehículo</Button>
      </div>
      <h2 className="text-[22px] font-extrabold mt-3 wrap-text">{vehicle.name}</h2>
      {vehicle.plate && <p className="text-sm">Placa {vehicle.plate}</p>}
      <div className="two mt-4">
        <div><p className="small">Kilometraje</p><strong className="money">{number(km)} km</strong></div>
        <div><p className="small">Costo/km</p><strong className="money">{distance > 0 ? money(expense / distance) : '—'}</strong></div>
      </div>
    </div>
    <div className="card stack">
      <h2 className="section-title mb-0!">Costos del vehículo</h2>
      {costs.length ? <>
        {bySource(costs, data.catalog_items).map(item => <div key={item.name} className="between border-b border-border py-2 text-sm">
          <span className="wrap-text">{item.name}</span><strong className="money primary-text">{money(item.value)}</strong>
        </div>)}
        <div className="between"><strong>Total</strong><strong className="money">{money(expense)}</strong></div>
      </> : <p className="muted">Aún no tienes gastos asociados a este vehículo.</p>}
    </div>
    <div className="card stack">
      <div className="between"><h2 className="section-title mb-0!">Mantenimiento</h2><Button tone="text" onClick={() => onMaintenance()}>+ Agregar</Button></div>
      {data.maintenance.length ? data.maintenance.map(item => <button key={item.id} className="row maintenance-item" onClick={() => onMaintenance(item)}>
        <span className="row-main"><strong>{item.name}</strong><span className="muted small block">Programado a los {number(item.due_km)} km</span></span>
        <span className="pill">{item.completed_at ? 'Realizado' : km >= item.due_km ? 'Pendiente' : 'Faltan ' + number(item.due_km - km) + ' km'}</span>
      </button>) : <p className="muted">Aún no has programado mantenimientos.</p>}
    </div>
  </SubScreen>
}

export function GoalsScreen({ data, now, onBack, edit }: { data: Snapshot; now: number; onBack: () => void; edit: (goal?: Goal) => void }) {
  return <SubScreen title="Mis metas" onBack={onBack}>
    {data.goals.length === 0 && <div className="card"><Empty title="Aún no tienes metas"
      action="Crear primera meta" onAction={() => edit()}>Define cuánta ganancia quieres alcanzar.</Empty></div>}
    {periods.map(period => {
      const goal = data.goals.find(item => item.period === period)
      if (!goal) return null
      const net = totals(inPeriod(data.movements, period, now)).net
      return <div key={period} className="card between">
        <div className="inline"><ProgressRing percent={progress(net, goal.amount)} />
          <div><strong>{goalName[period]}</strong><p className="money small">{money(net)} / {money(goal.amount)}</p></div>
        </div>
        <Button tone="text" onClick={() => edit(goal)}>Editar</Button>
      </div>
    })}
    {data.goals.length > 0 && data.goals.length < periods.length && <Button onClick={() => edit()}>Crear meta</Button>}
  </SubScreen>
}

export function ShiftSummary({ shift, movements, profile, onClose, onAnalysis }: {
  shift: Shift; movements: Movement[]; profile?: Profile; onClose: () => void; onAnalysis: () => void
}) {
  const items = movements.filter(item => item.shift_id === shift.id)
  const { income, expense, net } = totals(items)
  const minutes = Math.round((Date.parse(shift.ended_at!) - Date.parse(shift.started_at)) / 60_000)
  const km = shift.current_km - shift.start_km
  return <Sheet title="¡Jornada terminada! 🎉" onClose={onClose}>
    <div className="stack">
      <p className="muted">{dateLabel(shift.started_at)} · {timeLabel(shift.started_at)} a {timeLabel(shift.ended_at!)}</p>
      <div className="two">
        <Stat label="Tiempo trabajado" value={Math.floor(minutes / 60) + ' h ' + minutes % 60 + ' min'} icon="⏱" />
        <Stat label="Distancia" value={number(km) + ' km'} icon="📍" />
        <Stat label="Ingresos" value={money(income)} color="income-text" />
        <Stat label="Gastos" value={money(expense)} color="expense-text" />
      </div>
      <div className="card summary-hero">
        <p className="small">Ganancia real</p><p className="money text-3xl font-extrabold">{money(net)}</p>
        <div className="two mt-2"><p className="small">Por hora <strong className="money">{minutes ? money(net / (minutes / 60)) : '—'}</strong></p>
          <p className="small">Por km <strong className="money">{km ? money(net / km) : '—'}</strong></p></div>
      </div>
      {items.length ? <Sparkline items={items} /> : <p className="muted">Aún no hay movimientos asociados a esta jornada.</p>}
      {profile?.show_insights !== false && income > 0 &&
        <div className="feedback"><strong>✨ Resumen inteligente</strong><p>Los gastos representaron el {number(expense / income * 100)}% de los ingresos de esta jornada.</p></div>}
      <Button onClick={onAnalysis}>Ver análisis completo</Button>
      <Button tone="text" onClick={onClose}>Cerrar</Button>
    </div>
  </Sheet>
}
