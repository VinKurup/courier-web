import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from '@tanstack/react-router'
import { QueryClientProvider } from '@tanstack/react-query'
import { getRouter } from './router'
import { getContext } from './integrations/tanstack-query/root-provider'

import './styles.css'

const { queryClient } = getContext()
const router = getRouter()

// ClerkProvider is mounted in __root.tsx so it can swap publishableKey between
// the operator app (/dashboard, /power) and the shopper app (everywhere else).
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
)
