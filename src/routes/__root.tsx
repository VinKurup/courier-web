import {
  Outlet,
  createRootRouteWithContext,
  useMatches,
} from '@tanstack/react-router'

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
  const isAppShell = matches.some(
    (m) => m.fullPath.startsWith('/dashboard') || m.fullPath.startsWith('/power'),
  )

  if (isAppShell) {
    return <Outlet />
  }

  return (
    <>
      <Header />
      <Outlet />
      <Footer />
    </>
  )
}
