import {
  Outlet,
  createRootRouteWithContext,
  useRouterState,
} from '@tanstack/react-router'
import { ClerkProvider } from '@clerk/react'

import Header from '../components/Header'
import Footer from '../components/Footer'

import type { QueryClient } from '@tanstack/react-query'

interface MyRouterContext {
  queryClient: QueryClient
}

export const Route = createRootRouteWithContext<MyRouterContext>()({
  component: RootLayout,
})

function RootLayout() {
  const pathname = useRouterState({ select: (s) => s.location.pathname })

  // Shopper Clerk app is only used by /account (shopper order history +
  // loyalty). Everything else in this app — marketing landing, operator
  // dashboard, power admin — is operator-context.
  const isShopper = pathname.startsWith('/account')
  const publishableKey = isShopper
    ? import.meta.env.VITE_SHOPPER_CLERK_PUBLISHABLE_KEY
    : import.meta.env.VITE_CLERK_PUBLISHABLE_KEY

  // Chrome is a separate concern from provider: /dashboard and /power render
  // their own sidebar/layout, while /, /account, /privacy use the marketing
  // header/footer.
  const isBareLayout =
    pathname.startsWith('/dashboard') || pathname.startsWith('/power')

  return (
    <ClerkProvider key={isShopper ? 'shopper' : 'operator'} publishableKey={publishableKey}>
      {isBareLayout ? (
        <Outlet />
      ) : (
        <>
          <Header />
          <Outlet />
          <Footer />
        </>
      )}
    </ClerkProvider>
  )
}
