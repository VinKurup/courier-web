import { createFileRoute, Link } from '@tanstack/react-router'
import { useAuth } from '@clerk/react'

export const Route = createFileRoute('/')({
  component: LandingPage,
  head: () => ({
    meta: [
      { title: 'RunYourTable — The Commerce Platform for Independent Restaurants' },
      {
        name: 'description',
        content:
          'Menu, storefront, online ordering, loyalty, promos, and done-for-you marketing — one platform for independent restaurants. Built in Edmonton.',
      },
    ],
  }),
})

function LandingPage() {
  const { isSignedIn } = useAuth()
  const contactEmail = import.meta.env.VITE_CONTACT_EMAIL || 'hello@runyourtable.com'

  return (
    <div>
      {/* Hero */}
      <section className="relative overflow-hidden bg-[var(--color-primary)] text-white">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-[0.18]"
          style={{
            backgroundImage:
              'radial-gradient(circle at 20% 10%, rgba(197,160,89,0.55), transparent 45%), radial-gradient(circle at 85% 80%, rgba(197,160,89,0.35), transparent 50%)',
          }}
        />
        <div className="relative mx-auto max-w-5xl px-6 pt-28 pb-32 sm:pt-36 sm:pb-40">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-medium uppercase tracking-wider text-[var(--color-accent-light)] backdrop-blur">
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--color-accent)]" />
            Now piloting in Edmonton
          </div>
          <h1 className="mb-6 max-w-3xl font-serif text-5xl font-bold leading-[1.05] tracking-tight sm:text-6xl md:text-7xl">
            The commerce platform <br className="hidden sm:block" />
            <span className="text-[var(--color-accent)]">for independent restaurants.</span>
          </h1>
          <p className="mb-10 max-w-2xl text-lg leading-relaxed text-gray-300 sm:text-xl">
            Menu, storefront, ordering, loyalty, and marketing — in one place, on
            your own brand. Keep your customers. Keep your margins.
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <a
              href={`mailto:${contactEmail}`}
              className="inline-flex items-center gap-2 rounded-md bg-[var(--color-accent)] px-6 py-3 text-sm font-semibold uppercase tracking-wide text-[var(--color-primary)] no-underline transition hover:bg-[var(--color-accent-light)]"
            >
              Book a walkthrough
              <span aria-hidden>→</span>
            </a>
            <Link
              to="/dashboard"
              className="inline-flex items-center rounded-md border border-white/20 px-6 py-3 text-sm font-semibold uppercase tracking-wide text-white no-underline transition hover:bg-white/5"
            >
              {isSignedIn ? 'Go to Dashboard' : 'Sign In'}
            </Link>
          </div>
        </div>
      </section>

      {/* Pillars */}
      <section className="border-b border-[var(--color-border)] bg-white py-24">
        <div className="mx-auto max-w-6xl px-6">
          <div className="mb-16 max-w-2xl">
            <p className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-[var(--color-accent-dark)]">
              One platform
            </p>
            <h2 className="font-serif text-4xl font-bold leading-tight text-[var(--color-primary)] sm:text-5xl">
              Everything you need to run your table.
            </h2>
            <p className="mt-5 text-lg text-[var(--color-muted)]">
              Six tools you've been stitching together, in one place — on your own
              brand, working as one product.
            </p>
          </div>

          <div className="grid gap-px overflow-hidden rounded-2xl border border-[var(--color-border)] bg-[var(--color-border)] sm:grid-cols-2 lg:grid-cols-3">
            {[
              {
                title: 'Menu',
                desc: 'A menu that lives in one place and stays in sync everywhere — your storefront, your ordering page, your delivery channels.',
              },
              {
                title: 'Storefront',
                desc: 'A branded site that looks like you, not a template. Edit by chatting with an agent that knows your business.',
              },
              {
                title: 'Online ordering',
                desc: 'Pickup and delivery checkout, on your domain. Fast, mobile-first, and built for the customers who come back.',
              },
              {
                title: 'Loyalty',
                desc: "Rewards that earn you regulars. Track who's ordered five times this month and give them a reason to come back for the sixth.",
              },
              {
                title: 'Promos',
                desc: 'Describe the deal in plain English — "BOGO on margaritas after 9pm Friday" — and the platform builds the rest.',
              },
              {
                title: 'Content',
                desc: "Short videos for your socials, made for you. The platform plans the post, asks you for thirty seconds of phone footage, and edits the rest. Nothing goes out without your okay.",
              },
            ].map((item, idx) => (
              <div
                key={item.title}
                className="bg-white p-8 transition hover:bg-[var(--color-surface-warm)]"
              >
                <div className="mb-4 flex items-center gap-3">
                  <span className="font-serif text-sm font-semibold text-[var(--color-accent-dark)]">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <span className="h-px flex-1 bg-[var(--color-border)]" />
                </div>
                <h3 className="mb-3 font-serif text-2xl font-semibold text-[var(--color-primary)]">
                  {item.title}
                </h3>
                <p className="text-[15px] leading-relaxed text-[var(--color-muted)]">
                  {item.desc}
                </p>
              </div>
            ))}
          </div>

          <div className="mt-6 flex items-center gap-3 px-2">
            <span className="font-serif text-sm font-semibold text-[var(--color-accent-dark)]">07</span>
            <span className="h-px w-8 bg-[var(--color-border)]" />
            <p className="text-[15px] leading-relaxed text-[var(--color-muted)]">
              <span className="font-semibold text-[var(--color-primary)]">Delivery is next.</span>{' '}
              Integrated local delivery, dispatched automatically when an order comes in — no tablets, no juggling apps.
            </p>
          </div>
        </div>
      </section>

      {/* Positioning */}
      <section className="bg-[var(--color-surface-warm)] py-32">
        <div className="mx-auto max-w-4xl px-6">
          <h2 className="font-serif text-5xl font-bold leading-[1.05] tracking-tight text-[var(--color-primary)] sm:text-6xl">
            Built around <span className="text-[var(--color-accent-dark)]">your regulars.</span>
          </h2>
          <p className="mt-8 max-w-2xl text-xl leading-relaxed text-[var(--color-muted)]">
            The platform remembers your customers, rewards them, and gives you
            reasons to bring them back. The relationship is yours.
          </p>
        </div>
      </section>

      {/* Agent / setup */}
      <section className="border-y border-[var(--color-border)] bg-white py-24">
        <div className="mx-auto max-w-4xl px-6 text-center">
          <p className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-[var(--color-accent-dark)]">
            Setup in an afternoon
          </p>
          <h2 className="mb-6 font-serif text-4xl font-bold leading-tight text-[var(--color-primary)] sm:text-5xl">
            Tell the agent what you want. It builds the rest.
          </h2>
          <p className="mx-auto max-w-2xl text-lg text-[var(--color-muted)]">
            Describe your menu, your vibe, the deal you want to run. The platform
            turns it into a working storefront, ordering flow, and loyalty program.
            You stay in the conversation, not the spreadsheet.
          </p>
        </div>
      </section>

      {/* CTA */}
      <section className="bg-[var(--color-primary)] py-24 text-white">
        <div className="mx-auto max-w-3xl px-6 text-center">
          <h2 className="mb-5 font-serif text-4xl font-bold leading-tight sm:text-5xl">
            Working with restaurants in Edmonton now.
          </h2>
          <p className="mx-auto mb-10 max-w-xl text-lg text-gray-300">
            We'll walk you through what it looks like with your menu, your
            customers, and your numbers. Then you decide.
          </p>
          <a
            href={`mailto:${contactEmail}`}
            className="inline-flex items-center gap-2 rounded-md bg-[var(--color-accent)] px-8 py-3.5 text-sm font-semibold uppercase tracking-wide text-[var(--color-primary)] no-underline transition hover:bg-[var(--color-accent-light)]"
          >
            Get in touch
            <span aria-hidden>→</span>
          </a>
          <p className="mt-6 text-sm text-gray-400">
            {contactEmail}
          </p>
        </div>
      </section>
    </div>
  )
}
