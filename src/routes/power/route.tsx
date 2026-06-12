import { createFileRoute, Outlet, Link, useMatchRoute } from '@tanstack/react-router'
import { SignIn, useAuth, UserButton } from '@clerk/react'
import { useEffect, useState } from 'react'
import { fetchMe, type Me } from '#/lib/api'

export const Route = createFileRoute('/power')({
  component: PowerLayout,
})

function PowerLayout() {
  const { isSignedIn, isLoaded, getToken } = useAuth()
  const matchRoute = useMatchRoute()
  const [me, setMe] = useState<Me | null>(null)
  const [meLoading, setMeLoading] = useState(true)
  const [meError, setMeError] = useState<string | null>(null)

  useEffect(() => {
    if (!isSignedIn) {
      setMeLoading(false)
      return
    }
    ;(async () => {
      try {
        const token = await getToken()
        if (!token) return
        const result = await fetchMe(token)
        setMe(result)
      } catch (e) {
        setMeError(e instanceof Error ? e.message : 'Failed to load user')
      } finally {
        setMeLoading(false)
      }
    })()
  }, [isSignedIn, getToken])

  if (!isLoaded || meLoading) {
    return (
      <div className="flex h-screen items-center justify-center">
        <p className="text-sm text-[var(--color-muted)]">Loading...</p>
      </div>
    )
  }

  if (!isSignedIn) {
    return (
      <div className="flex h-screen items-center justify-center bg-[var(--color-surface)]">
        <SignIn routing="hash" fallbackRedirectUrl="/power" />
      </div>
    )
  }

  if (!me || !me.tags.includes('power')) {
    return (
      <div className="flex h-screen items-center justify-center bg-[var(--color-surface)]">
        <div className="max-w-md text-center">
          <h1 className="mb-2 font-serif text-2xl font-bold text-[var(--color-primary)]">
            Not authorized
          </h1>
          <p className="text-sm text-[var(--color-muted)]">
            {meError ?? 'You need the "power" tag to access this area.'}
          </p>
        </div>
      </div>
    )
  }

  const isIndex = matchRoute({ to: '/power', fuzzy: false })

  return (
    <div className="flex h-screen overflow-hidden bg-[var(--color-surface)]">
      <aside className="flex w-56 shrink-0 flex-col border-r border-[var(--color-border)] bg-white">
        <div className="flex h-14 items-center border-b border-[var(--color-border)] px-5">
          <Link to="/power" className="font-serif text-lg font-bold text-[var(--color-primary)] no-underline">
            Power
          </Link>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          <Link
            to="/power"
            className={`block rounded-lg px-3 py-2 text-sm font-medium no-underline transition ${
              isIndex
                ? 'bg-[var(--color-primary)] text-white'
                : 'text-[var(--color-muted)] hover:bg-[var(--color-surface)] hover:text-[var(--color-primary)]'
            }`}
          >
            Organizations
          </Link>
          <Link
            to="/power/content"
            className={`block rounded-lg px-3 py-2 text-sm font-medium no-underline transition ${
              matchRoute({ to: '/power/content', fuzzy: true })
                ? 'bg-[var(--color-primary)] text-white'
                : 'text-[var(--color-muted)] hover:bg-[var(--color-surface)] hover:text-[var(--color-primary)]'
            }`}
          >
            Content
          </Link>
        </nav>

        <div className="space-y-2 border-t border-[var(--color-border)] p-3">
          <Link
            to="/dashboard/menu"
            className="block rounded-lg px-3 py-2 text-sm text-[var(--color-muted)] no-underline hover:bg-[var(--color-surface)] hover:text-[var(--color-primary)]"
          >
            Back to dashboard
          </Link>
          <div className="px-3 py-1">
            <UserButton />
          </div>
        </div>
      </aside>

      <div className="flex flex-1 flex-col overflow-hidden">
        <Outlet />
      </div>
    </div>
  )
}
