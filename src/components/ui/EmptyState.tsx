import { Link } from '@tanstack/react-router'

interface Action {
  label: string
  href?: string
  onClick?: () => void
}

interface Props {
  title: string
  description?: string
  action?: Action
}

export function EmptyState({ title, description, action }: Props) {
  return (
    <div className="rounded-xl bg-white px-6 py-12 text-center">
      <h3 className="font-serif text-lg font-semibold text-[var(--color-primary)]">
        {title}
      </h3>
      {description && (
        <p className="mx-auto mt-2 max-w-sm text-sm text-[var(--color-muted)]">
          {description}
        </p>
      )}
      {action && (
        <div className="mt-5">
          {action.href ? (
            <Link
              to={action.href}
              className="inline-flex items-center rounded-lg bg-[var(--color-primary)] px-4 py-2 text-sm font-medium text-white no-underline transition hover:opacity-90"
            >
              {action.label}
            </Link>
          ) : (
            <button
              type="button"
              onClick={action.onClick}
              className="inline-flex items-center rounded-lg bg-[var(--color-primary)] px-4 py-2 text-sm font-medium text-white transition hover:opacity-90"
            >
              {action.label}
            </button>
          )}
        </div>
      )}
    </div>
  )
}
