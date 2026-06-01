import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider } from "@tanstack/react-router";
import { QueryClientProvider } from "@tanstack/react-query";
import { getRouter } from "./router";
import { getContext } from "./integrations/tanstack-query/root-provider";
import * as Sentry from "@sentry/react";

import "./styles.css";

// PWA scaffolding — registers a no-op service worker in production so the
// app is installable on iPad and so a future sprint can wire Web Push by
// adding handlers to `public/sw.js`. Gated to PROD to avoid Vite HMR
// conflicts with cached SW responses in dev.
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {
      // SW registration is non-critical; swallow so a failure here can't
      // block the app from booting.
    });
  });
}

const { queryClient } = getContext();
const router = getRouter();

if (import.meta.env.VITE_SENTRY_DSN) {
  Sentry.init({
    dsn: import.meta.env.VITE_SENTRY_DSN,
    environment: import.meta.env.MODE,
    release: import.meta.env.VITE_SENTRY_RELEASE,
    integrations: [
      Sentry.tanstackRouterBrowserTracingIntegration(router),
      Sentry.replayIntegration(),
    ],
    tracesSampleRate: 0.1,
    replaysSessionSampleRate: 0,
    replaysOnErrorSampleRate: 1.0,
    sendDefaultPii: false,
  });
}

// ClerkProvider is mounted in __root.tsx so it can swap publishableKey between
// the operator app (/dashboard, /power) and the shopper app (everywhere else).
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <Sentry.ErrorBoundary fallback={<p>Something went wrong.</p>}>
        <RouterProvider router={router} />
      </Sentry.ErrorBoundary>
    </QueryClientProvider>
  </StrictMode>,
);
