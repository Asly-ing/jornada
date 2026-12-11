import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { AuthScreen } from './jornada/auth'
import { createRepository, errorText, supabase } from './jornada/backend'
import { CatalogEditor, catalogTitle, GoalEditor, MaintenanceEditor, MovementEditor, ProfileEditor, ShiftEditor, VehicleEditor } from './jornada/editors'
import {
  dateLabel, money, movementLabel, number, subtypeLabel, timeLabel, totals, vehicleKm,
  type CatalogItem, type CatalogKind, type Goal, type Maintenance, type Movement, type MovementType,
  type Shift, type Snapshot, type Vehicle,
} from './jornada/model'
import {
  AnalyticsScreen, GoalsScreen, HomeScreen, MenuRow, MovementsScreen, ProfileScreen, ShiftSummary,
  SubScreen, VehicleScreen, type ProfileSection,
} from './jornada/screens'
import { Brand, Button, Empty, Sheet } from './jornada/ui'

const tabs = [
  { id: 'inicio', label: 'Inicio', icon: <path d="M3 10l9-8 9 8v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z M9 22V12h6v10" /> },
  { id: 'movimientos', label: 'Movimientos', icon: <path d="M8 6h13M8 12h13M8 18h13M3 6h.1M3 12h.1M3 18h.1" /> },
  { id: 'analisis', label: 'Análisis', icon: <path d="M3 20h18M6 19v-5M12 19V5M18 19v-9" /> },
  { id: 'perfil', label: 'Perfil', icon: <><circle cx="12" cy="7" r="4" /><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /></> },
] as const
type Tab = typeof tabs[number]['id']
type Page = Tab | 'vehicle' | 'goals' | 'category' | 'platform' | 'history'
type Dialog =
  | { kind: 'movement'; type: MovementType; item?: Movement }
  | { kind: 'shift'; mode: 'start' | 'edit' | 'finish'; item?: Shift }
  | { kind: 'summary'; item: Shift }
  | { kind: 'catalog'; catalog: CatalogKind; item?: CatalogItem }
  | { kind: 'goal'; item?: Goal }
  | { kind: 'vehicle'; item?: Vehicle }
  | { kind: 'maintenance'; item?: Maintenance }
  | { kind: 'profile'; mode: 'info' | 'notifications' | 'settings' }
  | { kind: 'export' }

function readPage(): Page {
  const page = new URLSearchParams(window.location.search).get('vista')
  if (page === 'vehicle' || page === 'goals' || page === 'category' || page === 'platform' || page === 'history') return page
  return tabs.find(tab => tab.id === page)?.id ?? 'inicio'
}

function writePage(page: Page, replace = false) {
  const url = new URL(window.location.href)
  url.searchParams.delete('auth')
  if (page === 'inicio') url.searchParams.delete('vista')
  else url.searchParams.set('vista', page)
  if (url.href !== window.location.href) {
    if (replace) window.history.replaceState(null, '', url)
    else window.history.pushState(null, '', url)
  }
}

function Navigation({ tab, detail, navigate, open }: {
  tab: Tab; detail: boolean; navigate: (tab: Tab) => void; open: (type: MovementType) => void
}) {
  const [expanded, setExpanded] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const menuId = 'movement-shortcuts'
  const choose = (type: MovementType) => { setExpanded(false); open(type) }
  return <>
    {expanded && <div className={'fab-backdrop' + (detail ? ' nav-detail' : '')} onClick={() => setExpanded(false)} aria-hidden="true" />}
    <nav className={'nav' + (detail ? ' nav-detail' : '')} aria-label="Navegación principal">
      <div className="nav-brand"><Brand /></div>
      {tabs.map(item => <button key={item.id}
        aria-current={tab === item.id ? (detail ? 'location' : 'page') : undefined}
        className={'nav-item nav-' + item.id + (tab === item.id ? ' active-dot' : '')}
        onClick={() => { setExpanded(false); navigate(item.id) }}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          {item.icon}
        </svg>{item.label}
      </button>)}
      <div className="fab-wrap" onKeyDown={event => {
        if (expanded && event.key === 'Escape') {
          setExpanded(false)
          trigger.current?.focus()
        }
      }}>
        <button ref={trigger} className="fab" aria-label="Registrar movimiento" aria-expanded={expanded}
          aria-controls={expanded ? menuId : undefined} onClick={() => setExpanded(value => !value)}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
          <span className="fab-label">Registrar movimiento</span>
        </button>
        {expanded && <div id={menuId} className="fab-menu animate-scale-in">
          <Button tone="income" onClick={() => choose('income')}>↑ Ingreso</Button>
          <Button tone="expense" onClick={() => choose('expense')}>↓ Gasto</Button>
        </div>}
      </div>
    </nav>
  </>
}

function exportRows(data: Snapshot) {
  return data.movements.map(item => [
    dateLabel(item.occurred_at), timeLabel(item.occurred_at), item.type === 'income' ? 'Ingreso' : 'Gasto',
    movementLabel(item, data.catalog_items), subtypeLabel(item, data.catalog_items), item.note, String(item.amount),
  ])
}

const exportHeadings = ['Fecha', 'Hora', 'Movimiento', 'Origen', 'Tipo', 'Nota', 'Valor (COP)']

function exportCsv(data: Snapshot) {
  const escapeCell = (cell: string) => {
    const safe = /^[\s]*[=+\-@]|^[\t\r\n]/.test(cell) ? "'" + cell : cell
    return '"' + safe.replace(/"/g, '""') + '"'
  }
  const sheet = [exportHeadings, ...exportRows(data)].map(row => row.map(escapeCell).join(';')).join('\r\n')
  const url = URL.createObjectURL(new Blob(['\uFEFF', sheet], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'jornada-movimientos.csv'
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 5000)
}

function PrintReport({ data, name }: { data: Snapshot; name: string }) {
  return <article className="print-report">
    <h1>Movimientos de Jornada</h1><p>{name}</p>
    <p>Ganancia acumulada {money(totals(data.movements).net)}</p>
    <table><thead><tr>{exportHeadings.map(value => <th key={value}>{value}</th>)}</tr></thead>
      <tbody>{exportRows(data).map((row, index) => <tr key={data.movements[index].id}>
        {row.map((value, col) => <td key={col}>{value}</td>)}
      </tr>)}</tbody>
    </table>
  </article>
}

function Workspace({ user, recovered }: { user: User; recovered: boolean }) {
  const repository = useMemo(() => createRepository(user.id), [user.id])
  const [page, setPage] = useState<Page>(readPage)
  const [parent, setParent] = useState<Tab>('perfil')
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [data, setData] = useState<Snapshot | null>(null)
  const [revision, setRevision] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState(recovered ? 'Contraseña actualizada.' : '')
  const [signingOut, setSigningOut] = useState(false)
  const [printing, setPrinting] = useState(false)
  const [now, setNow] = useState(Date.now)
  const content = useRef<HTMLElement>(null)

  useEffect(() => {
    const controller = new AbortController()
    repository.load(controller.signal).then(result => {
      if (!controller.signal.aborted) {
        setData(result)
        setLoading(false)
      }
    }).catch(cause => {
      if (!controller.signal.aborted) {
        setError(errorText(cause))
        setLoading(false)
      }
    })
    return () => controller.abort()
  }, [repository, revision])

  useEffect(() => {
    const update = () => { setNow(Date.now()) }
    const id = window.setInterval(update, 30_000)
    const pop = () => { setPage(readPage()); setDialog(null) }
    const afterPrint = () => setPrinting(false)
    window.addEventListener('focus', update)
    window.addEventListener('popstate', pop)
    window.addEventListener('afterprint', afterPrint)
    return () => {
      window.clearInterval(id)
      window.removeEventListener('focus', update)
      window.removeEventListener('popstate', pop)
      window.removeEventListener('afterprint', afterPrint)
    }
  }, [])

  useEffect(() => { content.current?.scrollTo(0, 0) }, [page])

  useEffect(() => {
    if (!notice) return
    const id = window.setTimeout(() => setNotice(''), 5000)
    return () => window.clearTimeout(id)
  }, [notice])

  function reload() {
    setLoading(true)
    setError('')
    setNow(Date.now())
    setRevision(value => value + 1)
  }

  function navigate(next: Page) {
    setDialog(null)
    setPage(next)
    writePage(next)
  }

  function openDetail(next: Page, from: Tab) {
    setParent(from)
    navigate(next)
  }

  const back = () => navigate(parent)
  const openMovement = (type: MovementType, item?: Movement) => setDialog({ kind: 'movement', type, item })

  async function signOut() {
    if (signingOut || !supabase) return
    setSigningOut(true)
    setError('')
    try {
      const { error } = await supabase.auth.signOut({ scope: 'local' })
      if (error) throw error
    } catch (cause) {
      setError(errorText(cause))
      setSigningOut(false)
    }
  }

  const profile = data?.profiles[0]
  const fallbackName = typeof user.user_metadata?.name === 'string' ? user.user_metadata.name.trim() : ''
  const name = profile?.name ?? (fallbackName || 'Usuario')
  const vehicle = data?.vehicles[0]
  const tab = tabs.find(item => item.id === page)?.id
  const onMenu = (section: ProfileSection) => {
    if (section === 'info' || section === 'notifications' || section === 'settings') {
      setDialog({ kind: 'profile', mode: section })
    } else if (section === 'export') {
      setDialog({ kind: 'export' })
    } else {
      openDetail(section, 'perfil')
    }
  }

  function renderPage(snapshot: Snapshot): ReactNode {
    switch (page) {
      case 'inicio': return <HomeScreen data={snapshot} name={name} now={now} openMovement={openMovement}
        onProfile={() => navigate('perfil')} onStart={() => setDialog({ kind: 'shift', mode: 'start' })}
        onFinish={item => setDialog({ kind: 'shift', mode: 'finish', item })}
        onEditShift={item => setDialog({ kind: 'shift', mode: 'edit', item })}
        onSummary={item => setDialog({ kind: 'summary', item })} onHistory={() => openDetail('history', 'inicio')}
        onVehicle={() => openDetail('vehicle', 'inicio')} onGoals={() => openDetail('goals', 'inicio')} />
      case 'movimientos': return <MovementsScreen data={snapshot} now={now} openMovement={openMovement} />
      case 'analisis': return <AnalyticsScreen data={snapshot} now={now} openMovement={openMovement} />
      case 'perfil': return <ProfileScreen data={snapshot} name={name} now={now} onMenu={onMenu} signOut={() => void signOut()} busy={signingOut} />
      case 'vehicle': return <VehicleScreen data={snapshot} onBack={back} onVehicle={item => setDialog({ kind: 'vehicle', item })}
        onMaintenance={item => setDialog({ kind: 'maintenance', item })} />
      case 'goals': return <GoalsScreen data={snapshot} now={now} onBack={back} edit={item => setDialog({ kind: 'goal', item })} />
      case 'history': return <SubScreen title="Historial de jornadas" onBack={back}>
        {snapshot.shifts.length ? <div className="card flush">
          {snapshot.shifts.map(item => <div key={item.id} className="flex items-center border-b border-border">
            <MenuRow icon="🛵" title={dateLabel(item.started_at)}
              subtitle={timeLabel(item.started_at) + ' · ' + (item.ended_at ? number(item.current_km - item.start_km) + ' km' : 'Activa')}
              onClick={() => setDialog(item.ended_at ? { kind: 'summary', item } : { kind: 'shift', mode: 'edit', item })} />
            {item.ended_at && <Button tone="text" onClick={() => setDialog({ kind: 'shift', mode: 'edit', item })}>Editar</Button>}
          </div>)}
        </div> : <div className="card"><Empty title="Aún no tienes jornadas" action="Comenzar jornada"
          onAction={() => setDialog({ kind: 'shift', mode: 'start' })} /></div>}
      </SubScreen>
      case 'category':
      case 'platform': {
        const kinds: CatalogKind[] = page === 'category' ? ['category', 'income_type'] : ['platform']
        return <SubScreen title={page === 'category' ? 'Categorías' : 'Mis plataformas'} onBack={back}>
          {kinds.map(kind => {
            const items = snapshot.catalog_items.filter(item => item.kind === kind)
            return <section className="card stack" key={kind}>
              <div className="between"><h2 className="section-title mb-0!">{catalogTitle[kind]}</h2>
                <Button tone="text" onClick={() => setDialog({ kind: 'catalog', catalog: kind })}>+ Agregar</Button></div>
              {items.length ? items.map(item => <MenuRow key={item.id} icon={item.icon || '＋'} title={item.name}
                subtitle={item.vehicle_cost ? 'Costo del vehículo' : undefined}
                onClick={() => setDialog({ kind: 'catalog', catalog: kind, item })} />)
                : <p className="muted">Aún no tienes opciones en esta lista.</p>}
            </section>
          })}
        </SubScreen>
      }
    }
  }

  function renderDialog(snapshot: Snapshot, active: Dialog) {
    const onClose = () => setDialog(null)
    const done = (message: string) => { setNotice(message); onClose(); reload() }
    const common = { done, onClose, repository }
    switch (active.kind) {
      case 'movement': return <MovementEditor {...common} type={active.type} movement={active.item}
        catalog={snapshot.catalog_items} shifts={snapshot.shifts} vehicle={vehicle} />
      case 'shift': return <ShiftEditor {...common} mode={active.mode} shift={active.item} vehicle={vehicle}
        odometer={vehicle && vehicleKm(vehicle, snapshot.shifts)} onEnd={item => setDialog({ kind: 'summary', item })} />
      case 'summary': return <ShiftSummary shift={active.item} movements={snapshot.movements} profile={profile}
        onClose={onClose} onAnalysis={() => navigate('analisis')} />
      case 'catalog': return <CatalogEditor {...common} kind={active.catalog} item={active.item} />
      case 'goal': return <GoalEditor {...common} goals={snapshot.goals} goal={active.item} />
      case 'vehicle': return <VehicleEditor {...common} vehicle={active.item} />
      case 'maintenance': return vehicle && <MaintenanceEditor {...common} vehicle={vehicle} item={active.item} />
      case 'profile': return <ProfileEditor {...common} mode={active.mode} profile={profile} name={name} email={user.email ?? ''} />
      case 'export': return <Sheet title="Exportar movimientos" onClose={onClose}>
        {snapshot.movements.length ? <div className="stack">
          <p className="muted">Exporta el historial de movimientos de tu cuenta.</p>
          <Button onClick={() => { exportCsv(snapshot); onClose(); setNotice('Archivo CSV generado.') }}>Descargar CSV</Button>
          <Button tone="secondary" onClick={() => {
            onClose()
            setPrinting(true)
            requestAnimationFrame(() => requestAnimationFrame(() => window.print()))
          }}>Imprimir o guardar como PDF</Button>
        </div> : <Empty title="Aún no tienes movimientos para exportar" action="Registrar ingreso"
          onAction={() => openMovement('income')} />}
      </Sheet>
    }
  }

  return <div className="app-shell workspace">
    {data && <Navigation key={page} tab={tab ?? (page === 'history' ? 'inicio' : parent)}
      detail={!tab} navigate={navigate} open={openMovement} />}
    <div className="workspace-body">
      {error && <div className="between feedback error workspace-feedback" role="alert"><span>{error}</span><Button tone="text" onClick={reload}>Reintentar</Button></div>}
      {notice && <p className="feedback workspace-feedback" role="status">{notice}</p>}
      {loading && <p className="muted small workspace-feedback" role="status">{data ? 'Actualizando datos…' : 'Cargando tus datos…'}</p>}
      <main ref={content} className="scroll-content" aria-busy={loading}>
        {data ? renderPage(data) : error && <section className="screen"><Brand /><Button tone="danger" onClick={() => void signOut()} disabled={signingOut}>Cerrar sesión</Button></section>}
      </main>
    </div>
    {data && dialog && <div className="dialog-host" key={dialog.kind}>{renderDialog(data, dialog)}</div>}
    {data && printing && <PrintReport data={data} name={name} />}
  </div>
}

export default function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  const [recoveryUser, setRecoveryUser] = useState('')
  const [recovered, setRecovered] = useState(false)
  const recoveryRoute = useRef(new URLSearchParams(window.location.search).get('auth') === 'recuperacion')
  const [initialError] = useState(() => {
    const hash = new URLSearchParams(window.location.hash.slice(1))
    return hash.has('error') ? 'El enlace no está disponible o venció. Solicita uno nuevo.' : ''
  })

  useEffect(() => {
    if (!supabase) return
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, next) => {
      if (event === 'PASSWORD_RECOVERY' && next) {
        sessionStorage.setItem('jornada-recovery', next.user.id)
        setRecoveryUser(next.user.id)
      }
      if (event === 'INITIAL_SESSION' && next && sessionStorage.getItem('jornada-recovery') === next.user.id) {
        setRecoveryUser(next.user.id)
      }
      if (event === 'SIGNED_OUT' || event === 'INITIAL_SESSION' && !next) {
        sessionStorage.removeItem('jornada-recovery')
        setRecoveryUser('')
        setRecovered(false)
        writePage('inicio', true)
        if (window.location.hash) window.history.replaceState(null, '', window.location.pathname + window.location.search)
      }
      setSession(next)
    })
    return () => subscription.unsubscribe()
  }, [])

  if (!supabase || session === undefined) {
    return <div className="app-shell auth-page"><main className="auth"><Brand />
      <div className="card" role="status">
        <h1>{supabase ? 'Comprobando sesión…' : 'Configura Jornada'}</h1>
        {!supabase && <p className="muted">Configura la URL y la clave pública de Supabase para habilitar el acceso.</p>}
      </div>
    </main></div>
  }

  if (!session || recoveryUser === session.user.id) {
    return <div className="app-shell auth-page"><main className="scroll-content"><AuthScreen client={supabase}
      initialError={initialError || (!session && recoveryRoute.current ? 'Solicita un enlace de recuperación nuevo.' : '')}
      recovering={Boolean(session && recoveryUser)} onRecovered={() => {
        sessionStorage.removeItem('jornada-recovery')
        writePage('inicio', true)
        setRecovered(true)
        setRecoveryUser('')
      }} /></main></div>
  }
  return <Workspace key={session.user.id} user={session.user} recovered={recovered} />
}
