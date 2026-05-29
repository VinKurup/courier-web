import { createFileRoute } from '@tanstack/react-router'
import { useAuth } from '@clerk/react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import {
  connectCustomDomain,
  disconnectCustomDomain,
  fetchCustomDomainStatus,
  fetchStorefront,
} from '#/lib/api'
import { PageHeader } from '#/components/ui/PageHeader'
import { StatusPill } from '#/components/ui/StatusPill'
import { CUSTOM_DOMAIN_PHASE } from '#/lib/status-labels'

export const Route = createFileRoute('/dashboard/settings/web-address')({
  component: WebAddressPage,
})

function WebAddressPage() {
  const { getToken } = useAuth()
  const queryClient = useQueryClient()
  const [domainInput, setDomainInput] = useState('')

  const { data: storefront, isLoading: loadingStorefront } = useQuery({
    queryKey: ['storefront'],
    queryFn: async () => {
      const token = await getToken()
      if (!token) throw new Error('Not authenticated')
      return fetchStorefront(token)
    },
    staleTime: 30_000,
  })

  const { data: domain } = useQuery({
    queryKey: ['custom-domain-status'],
    queryFn: async () => {
      const token = await getToken()
      if (!token) throw new Error('Not authenticated')
      return fetchCustomDomainStatus(token)
    },
    refetchInterval: (q) => {
      const phase = q.state.data?.status?.phase
      return phase === 'pending_dns' || phase === 'pending_ssl' ? 10_000 : false
    },
  })

  const connectMutation = useMutation({
    mutationFn: async (input: string) => {
      const token = await getToken()
      if (!token) throw new Error('Not authenticated')
      return connectCustomDomain(input, token)
    },
    onSuccess: () => {
      setDomainInput('')
      queryClient.invalidateQueries({ queryKey: ['custom-domain-status'] })
    },
  })

  const disconnectMutation = useMutation({
    mutationFn: async () => {
      const token = await getToken()
      if (!token) throw new Error('Not authenticated')
      return disconnectCustomDomain(token)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['custom-domain-status'] })
    },
  })

  const baseDomain = import.meta.env.VITE_BASE_DOMAIN || 'runyourtable.com'
  const subdomainUrl = storefront?.subdomain
    ? `${storefront.subdomain}.${baseDomain}`
    : null

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <PageHeader
        title="Web address"
        subtitle="The link customers use to reach your page."
        backTo="/dashboard/settings"
        backLabel="Settings"
      />
      <div className="flex-1 overflow-y-auto p-6">
        <div className="mx-auto max-w-2xl space-y-6">
          {loadingStorefront ? (
            <p className="text-sm text-[var(--color-muted)]">Loading…</p>
          ) : (
            <>
              <div className="rounded-xl border border-[var(--color-border)]/70 bg-white p-6">
                <h2 className="font-medium text-[var(--color-primary)]">Your free address</h2>
                <p className="mt-1 text-sm text-[var(--color-muted)]">
                  Every restaurant gets one on {baseDomain}. Share it on menus and receipts.
                </p>
                {subdomainUrl ? (
                  <div className="mt-3 flex items-center gap-2">
                    <span className="flex-1 truncate rounded bg-[var(--color-surface)] px-3 py-2 font-mono text-sm text-[var(--color-primary)]">
                      {subdomainUrl}
                    </span>
                    <a
                      href={`https://${subdomainUrl}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-lg border border-[var(--color-border)] px-3 py-2 text-sm text-[var(--color-muted)] transition hover:text-[var(--color-primary)]"
                    >
                      Open
                    </a>
                  </div>
                ) : (
                  <p className="mt-3 text-sm text-[var(--color-muted)]">
                    Not set up yet — contact us to choose one.
                  </p>
                )}
              </div>

              <div className="rounded-xl border border-[var(--color-border)]/70 bg-white p-6">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="font-medium text-[var(--color-primary)]">Your own domain</h2>
                  {domain?.connected && domain.status && (
                    <StatusPill tone={CUSTOM_DOMAIN_PHASE[domain.status.phase].tone}>
                      {CUSTOM_DOMAIN_PHASE[domain.status.phase].label}
                    </StatusPill>
                  )}
                </div>
                <p className="mt-1 text-sm text-[var(--color-muted)]">
                  Use a domain you own (like yourrestaurant.com) instead.
                </p>

                {!domain?.connected ? (
                  <form
                    className="mt-4 space-y-2"
                    onSubmit={(e) => {
                      e.preventDefault()
                      const value = domainInput.trim().toLowerCase()
                      if (!value) return
                      connectMutation.mutate(value)
                    }}
                  >
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={domainInput}
                        onChange={(e) => setDomainInput(e.target.value)}
                        placeholder="yourrestaurant.com"
                        autoComplete="off"
                        autoCapitalize="off"
                        spellCheck={false}
                        disabled={connectMutation.isPending}
                        className="flex-1 rounded-lg border border-[var(--color-border)] bg-white px-3 py-2 font-mono text-sm text-[var(--color-primary)] outline-none focus:border-[var(--color-primary)]"
                      />
                      <button
                        type="submit"
                        disabled={connectMutation.isPending || !domainInput.trim()}
                        className="rounded-lg bg-[var(--color-primary)] px-4 py-2 text-sm font-medium text-white transition disabled:opacity-50"
                      >
                        {connectMutation.isPending ? 'Connecting…' : 'Connect'}
                      </button>
                    </div>
                    {connectMutation.error ? (
                      <p className="text-xs text-red-600">
                        {(connectMutation.error as Error).message}
                      </p>
                    ) : (
                      <p className="text-xs text-[var(--color-muted)]">
                        After connecting, you'll get a CNAME record to add at your domain provider.
                      </p>
                    )}
                  </form>
                ) : (
                  <div className="mt-4">
                    <p className="text-sm font-semibold text-[var(--color-primary)]">{domain.domain}</p>
                    {(domain.status?.phase === 'pending_dns' ||
                      domain.status?.phase === 'pending_ssl') && (
                      <>
                        <p className="mt-2 text-xs text-[var(--color-muted)]">
                          This usually takes a few minutes after your domain is pointed at us. We'll switch over automatically.
                        </p>
                        {domain.cnameTarget && (
                          <div className="mt-3 rounded-lg border border-[var(--color-border)]/70 bg-[var(--color-surface)] p-3 text-xs">
                            <p className="font-medium text-[var(--color-primary)]">CNAME record to add at your DNS provider</p>
                            <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
                              <dt className="text-[var(--color-muted)]">Type</dt>
                              <dd className="font-mono text-[var(--color-primary)]">CNAME</dd>
                              <dt className="text-[var(--color-muted)]">Host</dt>
                              <dd className="font-mono text-[var(--color-primary)] break-all">{domain.domain}</dd>
                              <dt className="text-[var(--color-muted)]">Target</dt>
                              <dd className="font-mono text-[var(--color-primary)] break-all">{domain.cnameTarget}</dd>
                            </dl>
                          </div>
                        )}
                      </>
                    )}
                    {domain.status?.phase === 'error' && domain.status.verificationErrors?.length ? (
                      <p className="mt-2 text-xs text-red-600">
                        {domain.status.verificationErrors[0]}
                      </p>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => {
                        if (confirm(`Disconnect ${domain.domain}? Customers visiting that domain will stop seeing your storefront.`)) {
                          disconnectMutation.mutate()
                        }
                      }}
                      disabled={disconnectMutation.isPending}
                      className="mt-4 text-xs text-[var(--color-muted)] underline transition hover:text-red-600 disabled:opacity-50"
                    >
                      {disconnectMutation.isPending ? 'Disconnecting…' : 'Disconnect domain'}
                    </button>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
