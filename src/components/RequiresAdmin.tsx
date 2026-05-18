import type { ReactNode } from 'react'
import { useIsOperator } from '../lib/auth'

export function RequiresAdmin({ children }: { children: ReactNode }) {
  if (useIsOperator()) return <>{children}</>
  return (
    <div className="flex flex-1 items-center justify-center p-6">
      <div className="max-w-md text-center">
        <h1 className="mb-2 font-serif text-2xl font-bold text-[var(--color-primary)]">
          You don't have access to this page
        </h1>
        <p className="text-sm text-[var(--color-muted)]">
          Ask your administrator for access.
        </p>
      </div>
    </div>
  )
}
