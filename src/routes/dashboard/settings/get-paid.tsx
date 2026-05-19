import { createFileRoute } from '@tanstack/react-router'
import { useAuth } from '@clerk/react'
import { useEffect, useState } from 'react'
import {
  fetchConnectStatus,
  startConnectOnboarding,
  type ConnectStatus,
} from '#/lib/api'
import { PageHeader } from '#/components/ui/PageHeader'

export const Route = createFileRoute('/dashboard/settings/get-paid')({
  component: GetPaidPage,
})

function GetPaidPage() {
  const { getToken } = useAuth()
  const [status, setStatus] = useState<ConnectStatus | null>(null)
  const [loading, setLoading] = useState(true)
  const [starting, setStarting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    ;(async () => {
      setLoading(true)
      try {
        const token = await getToken()
        if (!token) return
        const s = await fetchConnectStatus(token)
        setStatus(s)
      } catch {
        setError("We couldn't check your payout setup right now.")
      } finally {
        setLoading(false)
      }
    })()
  }, [getToken])

  const handleStart = async () => {
    setStarting(true)
    setError(null)
    try {
      const token = await getToken()
      if (!token) return
      const returnUrl = `${window.location.origin}/dashboard/settings/get-paid`
      const { url } = await startConnectOnboarding(token, returnUrl, returnUrl)
      window.location.href = url
    } catch {
      setError('Could not start setup. Please try again.')
      setStarting(false)
    }
  }

  const ready =
    status?.onboardingComplete && status.chargesEnabled && status.payoutsEnabled

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <PageHeader
        title="Get paid"
        subtitle="Set up payouts so card sales land in your bank."
        backTo="/dashboard/settings"
        backLabel="Settings"
      />
      <div className="flex-1 overflow-y-auto p-6">
        <div className="mx-auto max-w-2xl rounded-xl border border-[var(--color-border)]/70 bg-white p-6">
          {loading ? (
            <p className="text-sm text-[var(--color-muted)]">Checking your payout setup…</p>
          ) : !status ? (
            <p className="text-sm text-red-600">{error ?? "We couldn't check your payout setup right now."}</p>
          ) : ready ? (
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <span className="inline-flex h-6 items-center rounded-full bg-emerald-50 px-2.5 text-xs font-semibold text-emerald-700">
                  Ready
                </span>
                <span className="text-sm text-[var(--color-primary)]">
                  You're set up to accept card payments and receive payouts.
                </span>
              </div>
              <p className="text-sm text-[var(--color-muted)]">
                Need to change your bank details or update a tax form? Open setup again — your existing details are saved.
              </p>
              <button
                onClick={handleStart}
                disabled={starting}
                className="rounded-lg border border-[var(--color-border)] px-4 py-2 text-sm font-medium text-[var(--color-primary)] transition hover:bg-[var(--color-surface)] disabled:opacity-50"
              >
                {starting ? 'Opening…' : 'Update bank details'}
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div>
                <span className="inline-flex h-6 items-center rounded-full bg-amber-50 px-2.5 text-xs font-semibold text-amber-800">
                  {status.connected ? 'Action needed' : 'Not set up'}
                </span>
                <p className="mt-2 text-sm text-[var(--color-primary)]">
                  {status.connected
                    ? "Finish a few last details so we can deposit your sales to your bank."
                    : 'Connect a bank account so customers can pay by card and money lands in your bank.'}
                </p>
                {status.connected &&
                  status.requirements &&
                  status.requirements.length > 0 && (
                    <ul className="mt-2 list-disc pl-5 text-xs text-[var(--color-muted)]">
                      {status.requirements.map((r) => (
                        <li key={r}>{r.replace(/_/g, ' ')}</li>
                      ))}
                    </ul>
                  )}
              </div>
              <button
                onClick={handleStart}
                disabled={starting}
                className="rounded-lg bg-[var(--color-primary)] px-5 py-2 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
              >
                {starting ? 'Opening…' : status.connected ? 'Finish setup' : 'Set up payouts'}
              </button>
              {error && <p className="text-xs text-red-600">{error}</p>}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
