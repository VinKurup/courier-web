import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/privacy')({
  component: PrivacyPage,
  head: () => ({
    meta: [
      { title: 'Privacy Policy — RunYourTable' },
      {
        name: 'description',
        content:
          'How RunYourTable collects, uses, and shares personal information for restaurant ordering and delivery services.',
      },
    ],
  }),
})

const LAST_UPDATED = 'May 6, 2026'
const CONTACT_EMAIL = 'hello@runyourtable.com'

function PrivacyPage() {
  return (
    <main className="bg-white py-16">
      <article className="mx-auto max-w-3xl px-4 text-[var(--color-primary)]">
        <header className="mb-12 border-b border-[var(--color-border)] pb-8">
          <h1 className="mb-3 font-serif text-4xl font-bold">Privacy Policy</h1>
          <p className="text-sm text-[var(--color-muted)]">Last updated: {LAST_UPDATED}</p>
        </header>

        <Section title="1. Introduction">
          <p>
            RunYourTable ("RunYourTable", "we", "us", or "our") provides online ordering, storefront, and
            delivery-coordination tools to independent restaurants. This Privacy Policy explains what
            personal information we collect when you use our services — whether you are a restaurant
            operator, a customer placing an order, or a visitor to our website — and how we use, share,
            and protect that information.
          </p>
          <p>
            We are based in Edmonton, Alberta, Canada and our handling of personal information is governed
            by Canada's Personal Information Protection and Electronic Documents Act (PIPEDA) and Alberta's
            Personal Information Protection Act (PIPA), as applicable.
          </p>
        </Section>

        <Section title="2. Information We Collect">
          <p>We collect the following categories of personal information:</p>
          <List>
            <li>
              <strong>Account information.</strong> For restaurant operators: name, email address, phone
              number, business name, business address, and authentication credentials. For customers
              creating an account: name, email address, phone number, and authentication credentials.
            </li>
            <li>
              <strong>Order information.</strong> Items ordered, order totals, special instructions,
              delivery address, delivery instructions, scheduled delivery time, and order history.
            </li>
            <li>
              <strong>Payment information.</strong> Payment is processed by our payment provider (Stripe);
              we do not store full card numbers on our servers. We receive a payment confirmation token
              and limited transaction metadata (last four digits, brand, success/failure).
            </li>
            <li>
              <strong>Location information.</strong> Pickup and delivery addresses, geocoded coordinates,
              and approximate distance — used to quote delivery fees and route couriers.
            </li>
            <li>
              <strong>Communications.</strong> Messages you send us via email or support channels.
            </li>
            <li>
              <strong>Technical information.</strong> IP address, browser type, device type, pages
              visited, and timestamps — collected through standard server logs and cookies.
            </li>
          </List>
        </Section>

        <Section title="3. How We Use Your Information">
          <p>We use personal information to:</p>
          <List>
            <li>create and operate restaurant and customer accounts;</li>
            <li>display restaurant menus and accept online orders;</li>
            <li>process payments and issue refunds;</li>
            <li>quote, dispatch, and track deliveries through third-party courier providers;</li>
            <li>send transactional notifications about orders (confirmations, status updates, receipts);</li>
            <li>provide customer support;</li>
            <li>detect, investigate, and prevent fraud or abuse;</li>
            <li>improve and maintain the service; and</li>
            <li>comply with legal obligations.</li>
          </List>
        </Section>

        <Section title="4. How We Share Your Information">
          <p>
            We share personal information with third-party service providers strictly as needed to
            operate the service. We do not sell personal information.
          </p>
          <List>
            <li>
              <strong>Delivery providers.</strong> When you place a delivery order, we share the
              delivery address, recipient name, recipient phone number, order value, and pickup
              business details with the courier provider that fulfills the delivery. Courier providers
              we use or may use include DoorDash Drive, Uber Direct, and Trexity. The courier provider
              uses this information to dispatch a driver, complete the delivery, and send status
              updates. Their use of your information is governed by their own privacy policies.
            </li>
            <li>
              <strong>Payment processor (Stripe).</strong> Payment card details are submitted directly to
              Stripe, which processes the transaction on our behalf. We share order amounts, customer
              identifiers, and refund instructions with Stripe.
            </li>
            <li>
              <strong>Authentication provider (Clerk).</strong> Account credentials and session data are
              managed by Clerk, our authentication provider.
            </li>
            <li>
              <strong>Hosting and infrastructure.</strong> Our application and database are hosted by
              third-party cloud providers (including Supabase and our application hosting provider) who
              store data on our behalf.
            </li>
            <li>
              <strong>Restaurants you order from.</strong> When you place an order, the restaurant
              receives your name, contact information, delivery address, and order details so they can
              prepare and fulfill the order.
            </li>
            <li>
              <strong>Legal and safety.</strong> We may disclose information when required by law,
              court order, or government request, or to protect the rights, property, or safety of
              RunYourTable, our users, or the public.
            </li>
            <li>
              <strong>Business transfers.</strong> If RunYourTable is involved in a merger, acquisition,
              or sale of assets, personal information may be transferred as part of that transaction.
            </li>
          </List>
        </Section>

        <Section title="5. International Data Transfers">
          <p>
            Some of our service providers operate or store data in the United States and other
            jurisdictions outside Canada. When personal information is transferred outside Canada, it
            may be subject to the laws of those jurisdictions, including lawful access by foreign
            government authorities.
          </p>
        </Section>

        <Section title="6. Data Retention">
          <p>
            We retain personal information for as long as needed to provide the service, comply with
            our legal obligations, resolve disputes, and enforce our agreements. Order records are
            retained for accounting and tax purposes for the period required by applicable law.
            Account information is retained for the lifetime of the account and deleted on request,
            subject to legal retention requirements.
          </p>
        </Section>

        <Section title="7. Your Rights">
          <p>Subject to applicable law, you have the right to:</p>
          <List>
            <li>access the personal information we hold about you;</li>
            <li>correct inaccurate or incomplete information;</li>
            <li>request deletion of your personal information;</li>
            <li>withdraw consent for processing where consent is the basis for processing; and</li>
            <li>file a complaint with a privacy regulator (the Office of the Privacy Commissioner of
              Canada, or the Office of the Information and Privacy Commissioner of Alberta).</li>
          </List>
          <p>
            To exercise these rights, contact us at{' '}
            <a className="underline" href={`mailto:${CONTACT_EMAIL}`}>
              {CONTACT_EMAIL}
            </a>
            . We may need to verify your identity before responding to a request.
          </p>
        </Section>

        <Section title="8. Cookies and Tracking">
          <p>
            We use cookies and similar technologies to keep you signed in, remember your preferences,
            and measure how the service is used. You can control cookies through your browser
            settings. Disabling cookies may prevent parts of the service from functioning.
          </p>
        </Section>

        <Section title="9. Security">
          <p>
            We use reasonable administrative, technical, and physical safeguards to protect personal
            information from loss, theft, and unauthorized access, disclosure, or modification. No
            system is perfectly secure; we cannot guarantee absolute security.
          </p>
        </Section>

        <Section title="10. Children's Privacy">
          <p>
            Our service is not directed to children under 13, and we do not knowingly collect personal
            information from children under 13. If you believe a child has provided us with personal
            information, please contact us and we will delete it.
          </p>
        </Section>

        <Section title="11. Changes to This Policy">
          <p>
            We may update this Privacy Policy from time to time. The "Last updated" date at the top of
            this page indicates when it was most recently revised. Material changes will be
            communicated through the service or by email where appropriate.
          </p>
        </Section>

        <Section title="12. Contact Us">
          <p>
            Questions, concerns, or requests about this Privacy Policy or our handling of your
            personal information can be sent to:
          </p>
          <p className="mt-3">
            RunYourTable
            <br />
            Edmonton, Alberta, Canada
            <br />
            <a className="underline" href={`mailto:${CONTACT_EMAIL}`}>
              {CONTACT_EMAIL}
            </a>
          </p>
        </Section>
      </article>
    </main>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mb-10">
      <h2 className="mb-3 font-serif text-2xl font-semibold">{title}</h2>
      <div className="space-y-3 leading-relaxed text-[var(--color-muted)]">{children}</div>
    </section>
  )
}

function List({ children }: { children: React.ReactNode }) {
  return <ul className="ml-6 list-disc space-y-2">{children}</ul>
}
