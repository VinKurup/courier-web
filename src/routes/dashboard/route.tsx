import {
  createFileRoute,
  Outlet,
  Link,
  useMatchRoute,
} from "@tanstack/react-router";
import {
  SignIn,
  OrganizationList,
  OrganizationSwitcher,
  useAuth,
  UserButton,
} from "@clerk/react";
import { useQuery } from "@tanstack/react-query";
import { TrialBanner } from "#/components/TrialBanner";
import { fetchStorefront } from "#/lib/api";
import { NotificationsProvider } from "#/components/notifications/notifications-store";
import { NotificationsHost } from "#/components/notifications/NotificationsHost";
import { SoundPill } from "#/components/notifications/SoundPill";
import { SnoozeChip } from "#/components/notifications/SnoozeChip";

export const Route = createFileRoute("/dashboard")({
  component: DashboardLayout,
});

// URL paths stay frozen — only labels change. Keeps Clerk callbacks, email
// receipt links, and bookmarks intact while the dashboard reads to operators
// as restaurant terms instead of SaaS terms.
// Subscription lives in the sidebar footer, not here — owners only touch it
// when changing plans or cards, not as part of daily workflow.
const sections = [
  { label: "Today", path: "/dashboard", adminOnly: true },
  { label: "Orders", path: "/dashboard/orders" },
  { label: "Reservations", path: "/dashboard/reservations" },
  { label: "Menu", path: "/dashboard/menu", adminOnly: true },
  { label: "Offers", path: "/dashboard/promos", adminOnly: true },
  { label: "Newsletters", path: "/dashboard/newsletters", adminOnly: true },
  { label: "Rewards", path: "/dashboard/loyalty", adminOnly: true },
  { label: "Your page", path: "/dashboard/storefront", adminOnly: true },
  { label: "Staff", path: "/dashboard/team", adminOnly: true },
  { label: "Settings", path: "/dashboard/settings", adminOnly: true },
] as const;

function DashboardLayout() {
  const { isSignedIn, isLoaded, orgId, orgRole, getToken } = useAuth();
  const matchRoute = useMatchRoute();
  const isAdmin = orgRole === "org:admin";

  const visibleSections = sections.filter(
    (s) => !("adminOnly" in s) || !s.adminOnly || isAdmin,
  );

  // Fetch storefront for the "View live page" link. Same queryKey as the
  // Your page editor so this dedupes with pages that already loaded it.
  // Admin-only because the API endpoint requires elevated access.
  const { data: storefront } = useQuery({
    queryKey: ["storefront"],
    queryFn: async () => {
      const token = await getToken();
      if (!token) throw new Error("Not authenticated");
      return fetchStorefront(token);
    },
    staleTime: 5 * 60 * 1000,
    enabled: isSignedIn === true && Boolean(orgId) && isAdmin,
  });

  const baseDomain = import.meta.env.VITE_STOREFRONT_BASE_DOMAIN || "localhost:5174";
  const protocol = baseDomain.startsWith("localhost") ? "http" : "https";
  const publicHost = storefront?.customDomain
    ? storefront.customDomain
    : storefront?.subdomain
      ? `${storefront.subdomain}.${baseDomain}`
      : null;
  const publicUrl = publicHost
    ? `${storefront?.customDomain ? "https" : protocol}://${publicHost}`
    : null;

  if (!isLoaded) {
    return (
      <div className="flex h-screen items-center justify-center">
        <p className="text-sm text-[var(--color-muted)]">Loading...</p>
      </div>
    );
  }

  // Step 1: Sign in
  if (!isSignedIn) {
    return (
      <div className="flex h-screen items-center justify-center bg-[var(--color-surface)]">
        <SignIn routing="hash" fallbackRedirectUrl="/dashboard" />
      </div>
    );
  }

  // Step 2: Must belong to an organization — no self-serve org creation
  if (!orgId) {
    return (
      <div className="flex h-screen items-center justify-center bg-[var(--color-surface)]">
        <div className="text-center">
          <h1 className="mb-2 font-serif text-2xl font-bold text-[var(--color-primary)]">
            Select your restaurant
          </h1>
          <p className="mb-6 text-sm text-[var(--color-muted)]">
            Choose the restaurant you want to manage.
          </p>
          <OrganizationList
            hidePersonal
            skipInvitationScreen
            afterSelectOrganizationUrl="/dashboard"
          />
          <p className="mt-8 text-xs text-[var(--color-muted)]">
            Don't see your restaurant? Contact us to get set up.
          </p>
        </div>
      </div>
    );
  }

  return (
    <NotificationsProvider>
    <div className="flex h-screen overflow-hidden bg-[var(--color-surface)]">
      {/* Sidebar */}
      <aside className="flex w-56 shrink-0 flex-col border-r border-[var(--color-border)] bg-white">
        {/* Logo */}
        <div className="flex h-14 items-center border-b border-[var(--color-border)] px-5">
          <Link
            to="/dashboard"
            className="font-serif text-lg font-bold text-[var(--color-primary)] no-underline"
          >
            RunYourTable
          </Link>
        </div>

        {/* Org switcher */}
        <div className="border-b border-[var(--color-border)] px-3 py-3">
          <OrganizationSwitcher
            hidePersonal
            afterSelectOrganizationUrl="/dashboard"
            appearance={{
              elements: {
                rootBox: "w-full",
                organizationSwitcherTrigger: "w-full justify-between",
              },
            }}
          />
        </div>

        {/* Section nav */}
        <nav className="flex-1 space-y-1 p-3">
          {visibleSections.map((s) => {
            // /dashboard (Home) needs exact match so it doesn't highlight on every sub-route.
            const isActive = matchRoute({
              to: s.path,
              fuzzy: s.path !== "/dashboard",
            });
            return (
              <Link
                key={s.path}
                to={s.path}
                className={`block rounded-lg px-3 py-2 text-sm font-medium no-underline transition ${
                  isActive
                    ? "bg-[var(--color-primary)] text-white"
                    : "text-[var(--color-muted)] hover:bg-[var(--color-surface)] hover:text-[var(--color-primary)]"
                }`}
              >
                {s.label}
              </Link>
            );
          })}
        </nav>

        {/* User area */}
        <div className="space-y-2 border-t border-[var(--color-border)] p-3">
          {publicUrl ? (
            <a
              href={publicUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="block rounded-lg px-3 py-2 text-sm text-[var(--color-muted)] no-underline hover:bg-[var(--color-surface)] hover:text-[var(--color-primary)]"
            >
              View live page ↗
            </a>
          ) : isAdmin ? (
            <Link
              to="/dashboard/storefront"
              className="block rounded-lg px-3 py-2 text-sm text-[var(--color-muted)] no-underline hover:bg-[var(--color-surface)] hover:text-[var(--color-primary)]"
            >
              View live page
            </Link>
          ) : null}
          {isAdmin && (
            <Link
              to="/dashboard/billing"
              className="block rounded-lg px-3 py-2 text-sm text-[var(--color-muted)] no-underline hover:bg-[var(--color-surface)] hover:text-[var(--color-primary)]"
            >
              Subscription
            </Link>
          )}
          <div className="px-3 py-1">
            <UserButton />
          </div>
        </div>
      </aside>

      {/* Main content */}
      <div className="flex flex-1 flex-col overflow-hidden">
        <div className="flex h-12 shrink-0 items-center justify-end gap-2 border-b border-[var(--color-border)] bg-white px-4">
          <SnoozeChip />
          <SoundPill />
        </div>
        <TrialBanner />
        <Outlet />
      </div>
    </div>
    <NotificationsHost />
    </NotificationsProvider>
  );
}
