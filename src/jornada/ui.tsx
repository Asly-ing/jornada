import { lazy, Suspense, useEffect, useId, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react'
import type { Movement } from './model'

const SparklineChart = lazy(() => import('./charts').then(module => ({ default: module.SparklineChart })))

export function Brand() {
  return <div className="brand">
    <span aria-hidden="true"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" /></svg></span>
    jornada
  </div>
}

export function Button({ tone = 'primary', className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & {
  tone?: 'primary' | 'secondary' | 'income' | 'expense' | 'danger' | 'text'
}) {
  return <button type="button" {...props} className={'button button-' + tone + ' ' + className} />
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="field"><span>{label}</span>{children}</label>
}

export function Empty({ title, children, action, onAction }: {
  title: string; children?: ReactNode; action?: string; onAction?: () => void
}) {
  return <div className="empty">
    <p className="strong">{title}</p>
    {children && <p className="muted">{children}</p>}
    {action && <Button onClick={onAction}>{action}</Button>}
  </div>
}

export function Sheet({ title, children, onClose, busy = false }: {
  title: string; children: ReactNode; onClose: () => void; busy?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])

  return <dialog ref={ref} aria-labelledby={id} aria-busy={busy} className="sheet animate-slide-up"
    onCancel={event => { event.preventDefault(); if (!busy) onClose() }}
    onClick={event => {
      if (event.target !== event.currentTarget || busy) return
      const rect = event.currentTarget.getBoundingClientRect()
      if (event.clientY < rect.top || event.clientY > rect.bottom || event.clientX < rect.left || event.clientX > rect.right) onClose()
    }}>
    <div className="sheet-handle" aria-hidden="true" />
    <div className="between sheet-heading">
      <h2 id={id}>{title}</h2>
      <button type="button" className="icon-button" disabled={busy} onClick={onClose} aria-label="Cerrar">×</button>
    </div>
    {children}
  </dialog>
}

export function ProgressRing({ percent, size = 64 }: { percent: number; size?: number }) {
  const stroke = size === 64 ? 6 : 4
  const radius = (size - stroke) / 2
  const length = 2 * Math.PI * radius
  return <div className="progress-ring" style={{ width: size, height: size }}>
    <svg width={size} height={size} aria-hidden="true">
      <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="#E8ECF4" strokeWidth={stroke} />
      <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="#6C5CE7" strokeWidth={stroke}
        strokeDasharray={length} strokeDashoffset={length * (1 - percent / 100)} strokeLinecap="round" />
    </svg>
    <span>{percent}%</span>
  </div>
}

export function Sparkline({ items }: { items: Movement[] }) {
  return <Suspense fallback={<div className="sparkline" />}><SparklineChart items={items} /></Suspense>
}

export function Stat({ label, value, color = '', icon }: { label: string; value: string; color?: string; icon?: string }) {
  return <div className={'stat ' + color}>
    {icon && <span aria-hidden="true">{icon}</span>}
    <span className="stat-label">{label}</span>
    <strong className="money">{value}</strong>
  </div>
}
