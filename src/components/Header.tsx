import { Link } from '@tanstack/react-router'
import { useAuth } from '@clerk/tanstack-react-start'

export default function Header() {
  const { isSignedIn, orgId } = useAuth()

  return (
    <header className="sticky top-0 z-50 border-b border-[var(--color-border)] bg-white/90 backdrop-blur-lg">
      <nav className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
        <Link to="/" className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-[var(--color-primary)] no-underline">
          <span className="flex h-8 w-8 items-center justify-center rounded bg-[var(--color-primary)] text-sm font-bold text-white">R</span>
          RunYourTable
        </Link>
        <div className="flex items-center gap-6 text-sm font-medium">
          <Link
            to="/restaurants"
            className="text-[var(--color-muted)] no-underline transition hover:text-[var(--color-primary)]"
            activeProps={{ className: 'text-[var(--color-primary)] no-underline font-semibold' }}
          >
            Order Now
          </Link>
          <Link
            to="/dashboard/menu"
            className="rounded bg-[var(--color-primary)] px-4 py-1.5 text-white no-underline transition hover:opacity-90"
          >
            {isSignedIn ? 'Dashboard' : 'Sign In'}
          </Link>
        </div>
      </nav>
    </header>
  )
}
