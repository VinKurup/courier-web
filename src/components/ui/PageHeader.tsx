import { Link } from '@tanstack/react-router'

interface Props {
  title: string
  subtitle?: string
  actions?: React.ReactNode
  backTo?: string
  backLabel?: string
}

export function PageHeader({ title, subtitle, actions, backTo, backLabel }: Props) {
  return (
    <div className="border-b border-[var(--color-border)] bg-white px-6 py-5">
      {backTo && (
        <Link
          to={backTo}
          className="mb-1 inline-flex items-center text-xs text-[var(--color-muted)] no-underline hover:text-[var(--color-primary)]"
        >
          ← {backLabel ?? 'Back'}
        </Link>
      )}
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-serif text-2xl font-bold text-[var(--color-primary)]">
            {title}
          </h1>
          {subtitle && (
            <p className="mt-1 text-sm text-[var(--color-muted)]">{subtitle}</p>
          )}
        </div>
        {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
      </div>
    </div>
  )
}
