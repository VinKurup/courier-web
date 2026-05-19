import { createFileRoute, Outlet } from '@tanstack/react-router'
import { RequiresAdmin } from '#/components/RequiresAdmin'

export const Route = createFileRoute('/dashboard/settings')({
  component: SettingsLayout,
})

function SettingsLayout() {
  return (
    <RequiresAdmin>
      <Outlet />
    </RequiresAdmin>
  )
}
