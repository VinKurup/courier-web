import { createFileRoute } from "@tanstack/react-router";
import { useAuth } from "@clerk/react";
import { useEffect, useState } from "react";
import {
  fetchMyRestaurants,
  updateRestaurant,
  fetchConnectStatus,
  startConnectOnboarding,
  type Restaurant,
  type ConnectStatus,
  type DeliveryOffsetMode,
  type PaymentMethod,
} from "#/lib/api";
import { HoursSettings } from "#/components/dashboard/HoursSettings";
import { RequiresAdmin } from "#/components/RequiresAdmin";

export const Route = createFileRoute("/dashboard/settings")({
  component: () => (
    <RequiresAdmin>
      <SettingsSection />
    </RequiresAdmin>
  ),
});

function SettingsSection() {
  const { getToken } = useAuth();
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  // Stripe Connect
  const [connectStatus, setConnectStatus] = useState<ConnectStatus | null>(
    null,
  );
  const [connectLoading, setConnectLoading] = useState(true);
  const [connectStarting, setConnectStarting] = useState(false);
  const [connectError, setConnectError] = useState<string | null>(null);

  // Form state
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [province, setProvince] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [deliveryEnabled, setDeliveryEnabled] = useState(false);
  const [maxDeliveryRadiusKm, setMaxDeliveryRadiusKm] = useState(10);
  const [deliveryOffsetMode, setDeliveryOffsetMode] =
    useState<DeliveryOffsetMode>("PASSTHROUGH");
  const [deliveryOffsetAmount, setDeliveryOffsetAmount] = useState("");
  const [acceptOnline, setAcceptOnline] = useState(true);
  const [acceptInStore, setAcceptInStore] = useState(true);

  useEffect(() => {
    (async () => {
      const token = await getToken();
      if (!token) return;
      const restaurants = await fetchMyRestaurants(token);
      const rest = restaurants?.[0];
      if (rest) {
        setRestaurant(rest);
        setName(rest.name);
        setAddress(rest.address);
        setCity(rest.city);
        setProvince(rest.province);
        setPostalCode(rest.postalCode);
        setPhone(rest.phone);
        setEmail(rest.email ?? "");
        setDeliveryEnabled(rest.deliveryEnabled);
        setMaxDeliveryRadiusKm(rest.maxDeliveryRadiusKm ?? 10);
        setDeliveryOffsetMode(rest.deliveryOffsetMode ?? "PASSTHROUGH");
        setDeliveryOffsetAmount(
          rest.deliveryOffsetAmountInCents != null
            ? (rest.deliveryOffsetAmountInCents / 100).toFixed(2)
            : "",
        );
        const methods = rest.acceptedPaymentMethods ?? ["ONLINE", "IN_STORE"];
        setAcceptOnline(methods.includes("ONLINE"));
        setAcceptInStore(methods.includes("IN_STORE"));
      }
      setLoading(false);
    })();
  }, [getToken]);

  // Load Stripe Connect status — re-runs after Stripe redirects back to this page
  useEffect(() => {
    (async () => {
      setConnectLoading(true);
      try {
        const token = await getToken();
        if (!token) return;
        const status = await fetchConnectStatus(token);
        setConnectStatus(status);
      } catch {
        setConnectError("Failed to load payment status.");
      } finally {
        setConnectLoading(false);
      }
    })();
  }, [getToken]);

  const handleStartConnect = async () => {
    setConnectStarting(true);
    setConnectError(null);
    try {
      const token = await getToken();
      if (!token) return;
      const returnUrl = `${window.location.origin}/dashboard/settings`;
      const { url } = await startConnectOnboarding(token, returnUrl, returnUrl);
      window.location.href = url;
    } catch {
      setConnectError("Failed to start Stripe onboarding. Please try again.");
      setConnectStarting(false);
    }
  };

  const handleSave = async () => {
    if (!restaurant) return;
    if (!acceptOnline && !acceptInStore) {
      alert("Select at least one accepted payment method.");
      return;
    }
    setSaving(true);
    setSaved(false);
    try {
      const token = await getToken();
      if (!token) return;
      const acceptedPaymentMethods: PaymentMethod[] = [
        ...(acceptOnline ? (["ONLINE"] as const) : []),
        ...(acceptInStore ? (["IN_STORE"] as const) : []),
      ];
      const updated = await updateRestaurant(
        restaurant.id,
        {
          name,
          address,
          city,
          province,
          postalCode,
          phone,
          email: email || undefined,
          deliveryEnabled,
          maxDeliveryRadiusKm,
          deliveryOffsetMode,
          deliveryOffsetAmountInCents: deliveryOffsetAmount
            ? Math.round(parseFloat(deliveryOffsetAmount) * 100)
            : undefined,
          acceptedPaymentMethods,
        },
        token,
      );
      setRestaurant(updated);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch (err) {
      alert("Failed to save settings.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <p className="text-sm text-[var(--color-muted)]">Loading settings...</p>
      </div>
    );
  }

  if (!restaurant) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <p className="text-sm text-[var(--color-muted)]">
          No restaurant found for this organization.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <div className="border-b border-[var(--color-border)] bg-white px-6 py-4">
        <h1 className="font-serif text-xl font-bold text-[var(--color-primary)]">
          Settings
        </h1>
        <p className="text-sm text-[var(--color-muted)]">
          Manage your restaurant details and delivery settings.
        </p>
      </div>

      <div className="flex-1 overflow-y-auto p-6">
        <div className="mx-auto max-w-2xl space-y-8">
          {/* Restaurant Info */}
          <section>
            <h2 className="mb-4 text-sm font-semibold uppercase text-[var(--color-muted)]">
              Restaurant Info
            </h2>
            <div className="space-y-4 rounded-lg border border-[var(--color-border)] bg-white p-5">
              <Field label="Restaurant Name" value={name} onChange={setName} />
              <Field label="Address" value={address} onChange={setAddress} />
              <div className="grid grid-cols-3 gap-4">
                <Field label="City" value={city} onChange={setCity} />
                <Field
                  label="Province"
                  value={province}
                  onChange={setProvince}
                />
                <Field
                  label="Postal Code"
                  value={postalCode}
                  onChange={setPostalCode}
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <Field
                  label="Phone"
                  value={phone}
                  onChange={setPhone}
                  type="tel"
                />
                <Field
                  label="Email"
                  value={email}
                  onChange={setEmail}
                  type="email"
                />
              </div>
            </div>
          </section>

          {/* Operating hours */}
          <section>
            <h2 className="mb-4 text-sm font-semibold uppercase text-[var(--color-muted)]">
              Hours
            </h2>
            <HoursSettings restaurantId={restaurant.id} />
          </section>

          {/* Delivery Settings */}
          {/* <section>
            <h2 className="mb-4 text-sm font-semibold uppercase text-[var(--color-muted)]">Delivery</h2>
            <div className="space-y-4 rounded-lg border border-[var(--color-border)] bg-white p-5">
              <label className="flex items-center gap-3">
                <input
                  type="checkbox"
                  checked={deliveryEnabled}
                  onChange={(e) => setDeliveryEnabled(e.target.checked)}
                  className="h-4 w-4 rounded border-gray-300"
                />
                <span className="text-sm font-medium text-[var(--color-primary)]">Delivery enabled</span>
              </label>

              {deliveryEnabled && (
                <>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[var(--color-muted)]">
                      Max delivery radius (km)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={50}
                      value={maxDeliveryRadiusKm}
                      onChange={(e) => setMaxDeliveryRadiusKm(Number(e.target.value))}
                      className="w-32 rounded border border-[var(--color-border)] px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[var(--color-muted)]">
                      Delivery fee policy
                    </label>
                    <select
                      value={deliveryOffsetMode}
                      onChange={(e) => setDeliveryOffsetMode(e.target.value as DeliveryOffsetMode)}
                      className="w-full rounded border border-[var(--color-border)] px-3 py-2 text-sm"
                    >
                      <option value="PASSTHROUGH">Customer pays the full delivery fee</option>
                      <option value="ABSORB_ALL">Restaurant covers delivery (free for customer)</option>
                      <option value="FIXED_OFFSET">Restaurant covers a fixed amount</option>
                      <option value="FREE_OVER_THRESHOLD">Free delivery over a subtotal threshold</option>
                    </select>
                    <p className="mt-1 text-xs text-[var(--color-muted)]">
                      DoorDash quotes the actual delivery cost (~$8.50). This setting decides what slice of that the customer sees at checkout.
                    </p>
                  </div>
                  {(deliveryOffsetMode === 'FIXED_OFFSET' || deliveryOffsetMode === 'FREE_OVER_THRESHOLD') && (
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[var(--color-muted)]">
                        {deliveryOffsetMode === 'FIXED_OFFSET' ? 'Amount restaurant absorbs ($)' : 'Free delivery over subtotal ($)'}
                      </label>
                      <input
                        type="number"
                        min={0}
                        step={0.01}
                        placeholder={deliveryOffsetMode === 'FIXED_OFFSET' ? 'e.g. 2.00' : 'e.g. 30.00'}
                        value={deliveryOffsetAmount}
                        onChange={(e) => setDeliveryOffsetAmount(e.target.value)}
                        className="w-40 rounded border border-[var(--color-border)] px-3 py-2 text-sm"
                      />
                    </div>
                  )}
                </>
              )}
            </div>
          </section> */}

          {/* Accepted payment methods */}
          <section>
            <h2 className="mb-4 text-sm font-semibold uppercase text-[var(--color-muted)]">
              Accepted at checkout
            </h2>
            <div className="space-y-3 rounded-lg border border-[var(--color-border)] bg-white p-5">
              <p className="text-xs text-[var(--color-muted)]">
                Choose how customers can pay on your storefront. At least one
                must be enabled.
              </p>
              <label className="flex items-center gap-3">
                <input
                  type="checkbox"
                  checked={acceptOnline}
                  onChange={(e) => setAcceptOnline(e.target.checked)}
                  className="h-4 w-4 rounded border-gray-300"
                />
                <span className="text-sm font-medium text-[var(--color-primary)]">
                  Pay online (Stripe)
                </span>
              </label>
              <label className="flex items-center gap-3">
                <input
                  type="checkbox"
                  checked={acceptInStore}
                  onChange={(e) => setAcceptInStore(e.target.checked)}
                  className="h-4 w-4 rounded border-gray-300"
                />
                <span className="text-sm font-medium text-[var(--color-primary)]">
                  Pay in-store at pickup
                </span>
              </label>
              {!acceptOnline && !acceptInStore && (
                <p className="text-xs text-red-600">
                  Select at least one payment method.
                </p>
              )}
            </div>
          </section>

          {/* Stripe Connect */}
          <section>
            <h2 className="mb-4 text-sm font-semibold uppercase text-[var(--color-muted)]">
              Stripe Connect
            </h2>
            <div className="rounded-lg border border-[var(--color-border)] bg-white p-5">
              {connectLoading ? (
                <p className="text-sm text-[var(--color-muted)]">
                  Loading payment status...
                </p>
              ) : !connectStatus ? (
                <p className="text-sm text-red-600">
                  {connectError ?? "Unable to load payment status."}
                </p>
              ) : connectStatus.onboardingComplete &&
                connectStatus.chargesEnabled &&
                connectStatus.payoutsEnabled ? (
                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex h-6 items-center rounded-full bg-green-100 px-2.5 text-xs font-semibold text-green-700">
                      Connected
                    </span>
                    <span className="text-sm text-[var(--color-primary)]">
                      Stripe is set up and ready to accept payments.
                    </span>
                  </div>
                  <button
                    onClick={handleStartConnect}
                    disabled={connectStarting}
                    className="text-xs font-medium text-[var(--color-muted)] underline hover:text-[var(--color-primary)] disabled:opacity-50"
                  >
                    {connectStarting
                      ? "Opening Stripe..."
                      : "Update Stripe details"}
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  <div>
                    <div className="mb-1 flex items-center gap-2">
                      <span className="inline-flex h-6 items-center rounded-full bg-amber-100 px-2.5 text-xs font-semibold text-amber-700">
                        {connectStatus.connected
                          ? "Action required"
                          : "Not connected"}
                      </span>
                    </div>
                    <p className="text-sm text-[var(--color-primary)]">
                      {connectStatus.connected
                        ? "Finish your Stripe setup to start accepting payments."
                        : "Connect a Stripe account so customers can pay and you can receive payouts."}
                    </p>
                    {connectStatus.connected &&
                      connectStatus.requirements &&
                      connectStatus.requirements.length > 0 && (
                        <ul className="mt-2 list-disc pl-5 text-xs text-[var(--color-muted)]">
                          {connectStatus.requirements.map((r) => (
                            <li key={r}>{r.replace(/_/g, " ")}</li>
                          ))}
                        </ul>
                      )}
                  </div>
                  <button
                    onClick={handleStartConnect}
                    disabled={connectStarting}
                    className="rounded bg-[var(--color-primary)] px-5 py-2 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
                  >
                    {connectStarting
                      ? "Opening Stripe..."
                      : connectStatus.connected
                        ? "Continue Stripe setup"
                        : "Connect with Stripe"}
                  </button>
                  {connectError && (
                    <p className="text-xs text-red-600">{connectError}</p>
                  )}
                </div>
              )}
            </div>
          </section>

          {/* Save */}
          <div className="flex items-center gap-4">
            <button
              onClick={handleSave}
              disabled={saving}
              className="rounded bg-[var(--color-primary)] px-6 py-2.5 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save Changes"}
            </button>
            {saved && (
              <span className="text-sm font-medium text-green-600">Saved!</span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  type = "text",
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
}) {
  return (
    <div>
      <label className="mb-1 block text-xs font-medium text-[var(--color-muted)]">
        {label}
      </label>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded border border-[var(--color-border)] px-3 py-2 text-sm text-[var(--color-primary)]"
      />
    </div>
  );
}
