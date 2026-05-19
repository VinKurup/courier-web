import { Link } from '@tanstack/react-router'

export type TaskStatus = 'todo' | 'done' | 'attention'

interface Props {
  title: string
  description: string
  href: string
  icon?: React.ReactNode
  status?: TaskStatus
  meta?: string
}

const STATUS_BADGE: Record<TaskStatus, { label: string; classes: string }> = {
  todo: { label: 'To do', classes: 'bg-gray-100 text-gray-600' },
  done: { label: 'Done', classes: 'bg-emerald-50 text-emerald-700' },
  attention: { label: 'Action needed', classes: 'bg-amber-50 text-amber-800' },
}

export function TaskTile({ title, description, href, icon, status, meta }: Props) {
  return (
    <Link
      to={href}
      className="group flex items-start gap-4 rounded-xl border border-[var(--color-border)]/70 bg-white p-5 no-underline transition hover:border-[var(--color-primary)]"
    >
      {icon && (
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[var(--color-surface)] text-[var(--color-primary)]">
          {icon}
        </div>
      )}
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <h3 className="font-medium text-[var(--color-primary)]">{title}</h3>
          {status && (
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${STATUS_BADGE[status].classes}`}
            >
              {STATUS_BADGE[status].label}
            </span>
          )}
        </div>
        <p className="mt-1 text-sm text-[var(--color-muted)]">{description}</p>
        {meta && (
          <p className="mt-1.5 text-xs text-[var(--color-muted)]">{meta}</p>
        )}
      </div>
      <span className="self-center text-[var(--color-muted)] transition group-hover:text-[var(--color-primary)]">
        →
      </span>
    </Link>
  )
}
