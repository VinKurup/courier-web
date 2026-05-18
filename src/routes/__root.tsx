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
  // Swap on the target pathname (location), not the resolved one. useMatches()
  // and resolvedLocation both lag during navigation, which causes operator
  // routes to briefly render under the shopper ClerkProvider — surfacing the
  // customer-portal sign-in to operators on every / -> /dashboard transition.
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  const isOperator =
    pathname.startsWith('/dashboard') || pathname.startsWith('/power')

  // Swap Clerk app based on the route subtree. Operator paths use the
  // existing Clerk app; everything else (storefront + shopper account) uses
  // the shopper Clerk app.
  const publishableKey = isOperator
    ? import.meta.env.VITE_CLERK_PUBLISHABLE_KEY
    : import.meta.env.VITE_SHOPPER_CLERK_PUBLISHABLE_KEY

  return (
    <ClerkProvider key={isOperator ? 'operator' : 'shopper'} publishableKey={publishableKey}>
      {isOperator ? (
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
