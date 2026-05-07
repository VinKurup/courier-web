import {
  Outlet,
  createRootRouteWithContext,
  useMatches,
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
  const matches = useMatches()
  const isOperator = matches.some(
    (m) => m.fullPath.startsWith('/dashboard') || m.fullPath.startsWith('/power'),
  )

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
