import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/terms')({
  component: TermsPage,
  head: () => ({
    meta: [
      { title: 'Terms of Service — RunYourTable' },
      {
        name: 'description',
        content:
          'The terms that govern use of RunYourTable by restaurants and by customers placing orders on RunYourTable-powered storefronts.',
      },
    ],
  }),
})

const LAST_UPDATED = 'May 25, 2026'
const CONTACT_EMAIL = 'hello@runyourtable.com'

function TermsPage() {
  return (
    <main className="bg-white py-16">
      <article className="mx-auto max-w-3xl px-4 text-[var(--color-primary)]">
        <header className="mb-12 border-b border-[var(--color-border)] pb-8">
          <h1 className="mb-3 font-serif text-4xl font-bold">Terms of Service</h1>
          <p className="text-sm text-[var(--color-muted)]">Last updated: {LAST_UPDATED}</p>
        </header>

        <Section title="1. Agreement to These Terms">
          <p>
            These Terms of Service ("Terms") are a binding agreement between you and RunYourTable
            ("RunYourTable", "we", "us", or "our"). They govern your access to and use of our
            websites, online-ordering storefronts, operator dashboard, and related services
            (together, the "Service").
          </p>
          <p>
            By creating an account, operating a storefront, or placing an order through a
            RunYourTable-powered storefront, you agree to these Terms and to our{' '}
            <a className="underline" href="/privacy">
              Privacy Policy
            </a>
            . If you do not agree, do not use the Service.
          </p>
        </Section>

        <Section title="2. The Service and the Parties">
          <p>
            RunYourTable provides online-ordering, storefront, loyalty, and delivery-coordination
            tools to independent restaurants. Three kinds of people use the Service:
          </p>
          <List>
            <li>
              <strong>Operators</strong> — restaurants and their staff who subscribe to RunYourTable
              to run a storefront and accept orders.
            </li>
            <li>
              <strong>Customers</strong> — people who browse a storefront and place orders.
            </li>
            <li>
              <strong>Visitors</strong> — anyone who uses our public websites.
            </li>
          </List>
          <p>
            RunYourTable provides the software and payment, loyalty, and delivery infrastructure.
            The restaurant is the merchant of record for the food and beverages it sells: it sets
            its menu, prices, and policies, and it — not RunYourTable — is responsible for preparing
            and fulfilling orders and for food safety and accuracy.
          </p>
        </Section>

        <Section title="3. Accounts">
          <p>
            You must provide accurate information when creating an account and keep it current. You
            are responsible for activity that occurs under your account and for keeping your
            credentials secure. Authentication is provided by our authentication provider (Clerk).
            Notify us promptly of any unauthorized use. You must be the age of majority in your
            province or territory to operate a storefront, and at least 13 years old to place an
            order.
          </p>
        </Section>

        <Section title="4. Operator Terms">
          <List>
            <li>
              <strong>Subscription.</strong> Operators pay a recurring subscription fee to use the
              Service, billed in advance through our payment processor on the plan you select.
              Subscription fees are non-refundable except where required by law. We may change
              pricing on prospective notice.
            </li>
            <li>
              <strong>Fees on orders.</strong> RunYourTable may charge a per-order finder's or
              service fee and pass through payment-processing and delivery costs. Applicable fees are
              disclosed in your dashboard before they apply.
            </li>
            <li>
              <strong>Payouts.</strong> Order proceeds, net of fees, refunds, and chargebacks, are
              transferred to your connected payment account on the schedule set by our payment
              processor. You are responsible for the tax treatment of your sales and payouts.
            </li>
            <li>
              <strong>Your content.</strong> You retain ownership of the menus, photos, descriptions,
              branding, and other content you provide. You grant us a license to host, display, and
              distribute that content as needed to operate your storefront and the Service. You are
              responsible for having the rights to everything you upload and for the accuracy of your
              menus, prices, allergen and ingredient information, and policies.
            </li>
            <li>
              <strong>Your policies.</strong> You may set your own refund, cancellation, and
              fulfillment policies within the Service. Where you do not set one, the platform default
              applies. Your policies must comply with applicable law.
            </li>
          </List>
        </Section>

        <Section title="5. Customer Terms (Orders and Payments)">
          <List>
            <li>
              <strong>Placing an order.</strong> When you place an order, you make an offer to
              purchase from the restaurant. The order is confirmed when the restaurant accepts it.
              Prices, taxes, and any delivery or service fees are shown before you pay.
            </li>
            <li>
              <strong>Payment.</strong> Payments are processed by Stripe. By submitting payment you
              authorize the charge for the order total shown, including applicable taxes and fees.
            </li>
            <li>
              <strong>Refunds and cancellations.</strong> Refunds and cancellations are governed by
              the restaurant's policy or the platform default. Approved refunds are issued to your
              original payment method through Stripe. Where loyalty rewards were earned or redeemed on
              an order, a refund may reverse the corresponding loyalty balance.
            </li>
            <li>
              <strong>Loyalty.</strong> Loyalty points and rewards have no cash value, are
              non-transferable, and may expire or be adjusted in connection with refunds, errors, or
              abuse.
            </li>
            <li>
              <strong>Delivery.</strong> Where delivery is offered, it may be fulfilled by a
              third-party courier. Estimated times are estimates, not guarantees. You are responsible
              for providing an accurate delivery address and for being available to receive the order.
            </li>
          </List>
        </Section>

        <Section title="6. Acceptable Use">
          <p>You agree not to:</p>
          <List>
            <li>use the Service for any unlawful, fraudulent, or harmful purpose;</li>
            <li>place orders you do not intend to pay for, or submit fraudulent payment information;</li>
            <li>
              upload content that is illegal, infringing, deceptive, or that misrepresents a product
              or business;
            </li>
            <li>
              interfere with, probe, or disrupt the Service, or attempt to gain unauthorized access
              to it or to other users' data;
            </li>
            <li>scrape, copy, or resell the Service or its content except as expressly permitted; or</li>
            <li>misuse loyalty, promotional, or coupon features.</li>
          </List>
        </Section>

        <Section title="7. Third-Party Services">
          <p>
            The Service relies on third parties — including Stripe (payments), our authentication and
            hosting providers, and courier providers such as DoorDash Drive, Uber Direct, and Trexity.
            Your use of those services through RunYourTable is also subject to their terms. We are not
            responsible for the acts or omissions of third-party providers.
          </p>
        </Section>

        <Section title="8. Intellectual Property">
          <p>
            The Service — including its software, design, and the RunYourTable name and logo — is
            owned by RunYourTable and protected by intellectual-property laws. We grant you a limited,
            non-exclusive, non-transferable, revocable license to use the Service in accordance with
            these Terms. Operator and customer content remains the property of its owner, as described
            above.
          </p>
        </Section>

        <Section title="9. Disclaimers">
          <p>
            The Service is provided "as is" and "as available" without warranties of any kind, whether
            express or implied, including implied warranties of merchantability, fitness for a
            particular purpose, and non-infringement. We do not warrant that the Service will be
            uninterrupted, error-free, or secure. RunYourTable is not the seller of food and does not
            prepare, handle, or deliver orders; the restaurant is solely responsible for the food it
            sells, including its safety, quality, and the accuracy of allergen and ingredient
            information.
          </p>
        </Section>

        <Section title="10. Limitation of Liability">
          <p>
            To the fullest extent permitted by law, RunYourTable and its officers, employees, and
            suppliers will not be liable for any indirect, incidental, special, consequential, or
            punitive damages, or for any loss of profits, revenue, data, or goodwill, arising out of
            or relating to your use of the Service. Our total liability for any claim relating to the
            Service will not exceed the greater of the amounts you paid to RunYourTable in the three
            months before the event giving rise to the claim, or CAD $100. Some jurisdictions do not
            allow certain limitations, so some of the above may not apply to you.
          </p>
        </Section>

        <Section title="11. Indemnification">
          <p>
            You agree to indemnify and hold harmless RunYourTable from any claims, damages, and
            expenses (including reasonable legal fees) arising out of your use of the Service, your
            content, your sale of food and beverages, or your breach of these Terms or of applicable
            law.
          </p>
        </Section>

        <Section title="12. Suspension and Termination">
          <p>
            You may stop using the Service at any time. We may suspend or terminate your access if you
            breach these Terms, create risk or legal exposure for us, or for prolonged inactivity, with
            notice where practicable. On termination, your right to use the Service ends. Provisions
            that by their nature should survive — including ownership, disclaimers, limitation of
            liability, and indemnification — survive termination.
          </p>
        </Section>

        <Section title="13. Governing Law">
          <p>
            These Terms are governed by the laws of the Province of Alberta and the federal laws of
            Canada applicable there, without regard to conflict-of-laws rules. You agree to the
            exclusive jurisdiction of the courts located in Edmonton, Alberta for any dispute that is
            not otherwise resolved.
          </p>
        </Section>

        <Section title="14. Changes to These Terms">
          <p>
            We may update these Terms from time to time. The "Last updated" date above indicates when
            they were most recently revised. Material changes will be communicated through the Service
            or by email where appropriate. Your continued use of the Service after changes take effect
            constitutes acceptance of the revised Terms.
          </p>
        </Section>

        <Section title="15. Contact Us">
          <p>Questions about these Terms can be sent to:</p>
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
