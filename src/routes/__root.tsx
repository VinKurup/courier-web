import {
  HeadContent,
  Outlet,
  Scripts,
  createRootRouteWithContext,
  useMatches,
} from '@tanstack/react-router'
import { ClerkProvider } from '@clerk/tanstack-react-start'

import appCss from '../styles.css?url'
import Header from '../components/Header'
import Footer from '../components/Footer'

import type { QueryClient } from '@tanstack/react-query'

interface MyRouterContext {
  queryClient: QueryClient
}

export const Route = createRootRouteWithContext<MyRouterContext>()({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: 'RunYourTable — Local Delivery for Edmonton' },
      { name: 'description', content: 'Order from your favourite Edmonton restaurants. Delivered fast by local drivers.' },
    ],
    links: [
      { rel: 'stylesheet', href: appCss },
    ],
  }),
  component: RootLayout,
  shellComponent: RootDocument,
})

function RootLayout() {
  const matches = useMatches()
  const isDashboard = matches.some((m) => m.fullPath.startsWith('/dashboard'))

  if (isDashboard) {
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

function RootDocument({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body className="min-h-screen font-sans antialiased">
        <ClerkProvider>
          {children}
        </ClerkProvider>
        <Scripts />
      </body>
    </html>
  )
}
