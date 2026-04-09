import { createFileRoute, Link } from '@tanstack/react-router'
import { useAuth } from '@clerk/react'

export const Route = createFileRoute('/')({
  component: LandingPage,
  head: () => ({
    meta: [
      { title: 'RunYourTable — Delivery Infrastructure for Edmonton Restaurants' },
      { name: 'description', content: 'Online ordering, delivery, and storefront tools for Edmonton restaurants. Keep your customers and your margins.' },
    ],
  }),
})

function LandingPage() {
  const { isSignedIn } = useAuth()

  return (
    <div>
      {/* Hero */}
      <section className="bg-[var(--color-primary)] py-28 text-white">
        <div className="mx-auto max-w-3xl px-4 text-center">
          <h1 className="mx-auto mb-6 max-w-2xl font-serif text-5xl font-bold leading-tight sm:text-6xl">
            Delivery infrastructure for your restaurant.
          </h1>
          <p className="mx-auto mb-10 max-w-xl text-lg text-gray-300">
            We set up your online ordering, build your storefront, and handle delivery — so you keep your customers and your margins.
          </p>
          <Link
            to="/dashboard/menu"
            className="inline-block rounded bg-[var(--color-accent)] px-8 py-3.5 text-sm font-semibold uppercase tracking-wide text-[var(--color-primary)] no-underline transition hover:bg-[var(--color-accent-light)]"
          >
            {isSignedIn ? 'Go to Dashboard' : 'Sign In'}
          </Link>
        </div>
      </section>

      {/* What we do */}
      <section className="py-20">
        <div className="mx-auto max-w-4xl px-4">
          <h2 className="mb-14 text-center font-serif text-3xl font-bold text-[var(--color-primary)]">
            What you get
          </h2>
          <div className="grid gap-10 sm:grid-cols-3">
            {[
              { title: 'Online ordering', desc: 'Your own branded storefront where customers order directly from you.' },
              { title: 'Local delivery', desc: 'We handle the logistics. Local drivers pick up and deliver for you.' },
              { title: 'No commissions', desc: 'No 30% platform fees. A flat subscription so you keep your margins.' },
            ].map((item) => (
              <div key={item.title} className="text-center">
                <h3 className="mb-2 text-lg font-semibold text-[var(--color-primary)]">{item.title}</h3>
                <p className="text-[var(--color-muted)]">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Contact */}
      <section className="border-t border-[var(--color-border)] bg-[var(--color-surface-warm)] py-20">
        <div className="mx-auto max-w-2xl px-4 text-center">
          <h2 className="mb-4 font-serif text-3xl font-bold text-[var(--color-primary)]">
            Interested?
          </h2>
          <p className="mb-8 text-[var(--color-muted)]">
            We're working with restaurants in Edmonton. Reach out and we'll show you how it works with your menu.
          </p>
          <a
            href={`mailto:${import.meta.env.VITE_CONTACT_EMAIL || 'hello@runyourtable.com'}`}
            className="inline-block rounded bg-[var(--color-primary)] px-8 py-3.5 text-sm font-semibold uppercase tracking-wide text-white no-underline transition hover:bg-gray-800"
          >
            Get in touch
          </a>
        </div>
      </section>
    </div>
  )
}
