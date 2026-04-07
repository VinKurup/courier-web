import { createFileRoute, Link } from '@tanstack/react-router'

export const Route = createFileRoute('/')({
  component: LandingPage,
  head: () => ({
    meta: [
      { title: 'RunYourTable — Delivery Infrastructure for Edmonton Restaurants' },
      { name: 'description', content: 'Order directly from Edmonton restaurants. No commissions, no middleman. Fast delivery by local drivers.' },
    ],
  }),
})

function LandingPage() {
  return (
    <div>
      {/* Hero */}
      <section className="bg-[var(--color-primary)] py-24 text-white">
        <div className="mx-auto max-w-6xl px-4 text-center">
          <p className="mb-4 text-sm font-semibold uppercase tracking-widest text-[var(--color-accent)]">
            Direct from the kitchen
          </p>
          <h1 className="mx-auto mb-6 max-w-3xl font-serif text-5xl font-bold leading-tight sm:text-6xl">
            Your favourite restaurants, delivered.
          </h1>
          <p className="mx-auto mb-10 max-w-xl text-lg text-gray-300">
            Order straight from Edmonton restaurants. No 30% commissions. The restaurant keeps more, you pay less, and a local driver brings it to your door.
          </p>
          <Link
            to="/restaurants"
            className="inline-block rounded bg-[var(--color-accent)] px-8 py-3.5 text-sm font-semibold uppercase tracking-wide text-[var(--color-primary)] no-underline transition hover:bg-[var(--color-accent-light)]"
          >
            Order Now
          </Link>
        </div>
      </section>

      {/* How it works */}
      <section className="py-20">
        <div className="mx-auto max-w-6xl px-4">
          <p className="mb-2 text-center text-sm font-semibold uppercase tracking-widest text-[var(--color-accent-dark)]">
            How it works
          </p>
          <h2 className="mb-14 text-center font-serif text-3xl font-bold text-[var(--color-primary)]">
            Three steps to your door
          </h2>
          <div className="grid gap-10 sm:grid-cols-3">
            {[
              { step: '01', title: 'Pick a restaurant', desc: 'Browse local restaurants in your area and explore their menu.' },
              { step: '02', title: 'Place your order', desc: 'Add items to your cart, customize with modifiers, and checkout.' },
              { step: '03', title: 'Get it delivered', desc: 'A local driver picks it up and brings it straight to you.' },
            ].map((item) => (
              <div key={item.step} className="text-center">
                <p className="mb-3 font-serif text-3xl font-bold text-[var(--color-accent)]">{item.step}</p>
                <h3 className="mb-2 text-lg font-semibold text-[var(--color-primary)]">{item.title}</h3>
                <p className="text-[var(--color-muted)]">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Value prop */}
      <section className="border-t border-[var(--color-border)] bg-white py-20">
        <div className="mx-auto max-w-6xl px-4">
          <p className="mb-2 text-center text-sm font-semibold uppercase tracking-widest text-[var(--color-accent-dark)]">
            Why RunYourTable
          </p>
          <h2 className="mb-14 text-center font-serif text-3xl font-bold text-[var(--color-primary)]">
            Better for everyone
          </h2>
          <div className="grid gap-6 sm:grid-cols-3">
            <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-warm)] p-8 text-center">
              <p className="mb-2 font-serif text-4xl font-bold text-[var(--color-primary)]">~30%</p>
              <p className="text-sm text-[var(--color-muted)]">saved by restaurants vs. delivery apps</p>
            </div>
            <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-warm)] p-8 text-center">
              <p className="mb-2 font-serif text-4xl font-bold text-[var(--color-primary)]">Local</p>
              <p className="text-sm text-[var(--color-muted)]">drivers from your neighbourhood</p>
            </div>
            <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-surface-warm)] p-8 text-center">
              <p className="mb-2 font-serif text-4xl font-bold text-[var(--color-primary)]">Direct</p>
              <p className="text-sm text-[var(--color-muted)]">the restaurant gets your order, not a middleman</p>
            </div>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="bg-[var(--color-surface-warm)] py-20">
        <div className="mx-auto max-w-2xl px-4 text-center">
          <h2 className="mb-4 font-serif text-3xl font-bold text-[var(--color-primary)]">
            Own a restaurant?
          </h2>
          <p className="mb-8 text-[var(--color-muted)]">
            We build your online ordering, connect your POS, and handle delivery — so you keep your customers and your margins.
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
