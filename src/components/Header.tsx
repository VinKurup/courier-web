import { Link } from '@tanstack/react-router'
import { useAuth } from '@clerk/react'
import LogoMark from './LogoMark'

export default function Header() {
  const { isSignedIn } = useAuth()

  return (
    <header className="sticky top-0 z-50 border-b border-[var(--color-border)] bg-white/90 backdrop-blur-lg">
      <nav className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
        <Link to="/" className="flex items-center gap-1.5 no-underline">
          <LogoMark className="h-9 w-9" />
          <span className="text-xl tracking-tight text-[var(--color-primary)]">
            <span className="font-light">runyour</span><span className="font-bold">table</span>
          </span>
        </Link>
        <div className="flex items-center gap-6 text-sm font-medium">
          {/* Hard navigation so the operator ClerkProvider mounts from a fresh
              boot instead of swapping mid-SPA-transition (which briefly renders
              the shopper "Customer Portal" sign-in). */}
          <a
            href="/dashboard"
            className="rounded bg-[var(--color-primary)] px-4 py-1.5 text-white no-underline transition hover:opacity-90"
          >
            {isSignedIn ? 'Dashboard' : 'Sign In'}
          </a>
        </div>
      </nav>
    </header>
  )
}
