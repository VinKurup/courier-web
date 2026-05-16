import { createFileRoute, Link } from '@tanstack/react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useAuth } from '@clerk/react'
import {
  fetchMyRestaurants,
  fetchTables,
  createTable,
  updateTable,
  deactivateTable,
  type Table,
} from '#/lib/api'

export const Route = createFileRoute('/dashboard/tables')({
  component: TablesSection,
})

function TablesSection() {
  const { getToken } = useAuth()
  const queryClient = useQueryClient()
  const [newName, setNewName] = useState('')
  const [newSeats, setNewSeats] = useState(2)
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const { data: restaurants } = useQuery({
    queryKey: ['my-restaurants'],
    queryFn: async () => {
      const token = await getToken()
      if (!token) throw new Error('Not authenticated')
      return fetchMyRestaurants(token)
    },
    staleTime: 5 * 60 * 1000,
  })
  const restaurant = restaurants?.[0]

  const { data: tables } = useQuery({
    queryKey: ['tables', restaurant?.id],
    queryFn: async () => {
      const token = await getToken()
      if (!token) throw new Error('Not authenticated')
      return fetchTables(restaurant!.id, token)
    },
    enabled: !!restaurant,
    staleTime: 30_000,
  })

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['tables', restaurant?.id] })

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!restaurant) return
    setCreating(true)
    setError(null)
    try {
      const token = await getToken()
      if (!token) throw new Error('Not authenticated')
      await createTable(restaurant.id, token, { name: newName.trim(), seats: newSeats })
      setNewName('')
      setNewSeats(2)
      invalidate()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setCreating(false)
    }
  }

  if (!restaurant) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <p className="text-sm text-[var(--color-muted)]">Loading…</p>
      </div>
    )
  }

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <div className="border-b border-[var(--color-border)] bg-white px-6 py-4">
        <h1 className="font-serif text-xl font-bold text-[var(--color-primary)]">Tables</h1>
        <p className="text-sm text-[var(--color-muted)]">
          Bookable tables drive reservation capacity.{' '}
          <Link to="/dashboard/reservations" className="underline">
            Back to reservations
          </Link>
        </p>
      </div>

      <div className="flex-1 overflow-y-auto p-6">
        <form onSubmit={handleAdd} className="mb-6 flex flex-wrap items-end gap-3 rounded-lg border border-[var(--color-border)] bg-white p-4">
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-[var(--color-muted)]">Table name</span>
            <input
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="T1, Patio 3, Bar 2…"
              className="rounded-lg border border-[var(--color-border)] px-3 py-2 text-sm"
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-[var(--color-muted)]">Seats</span>
            <input
              type="number"
              min={1}
              max={50}
              value={newSeats}
              onChange={(e) => setNewSeats(Number(e.target.value))}
              className="w-24 rounded-lg border border-[var(--color-border)] px-3 py-2 text-sm"
            />
          </label>
          <button
            type="submit"
            disabled={creating || !newName.trim()}
            className="rounded-lg bg-[var(--color-primary)] px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
          >
            {creating ? 'Adding…' : '+ Add table'}
          </button>
          {error && <p className="ml-2 text-xs text-red-600">{error}</p>}
        </form>

        <div className="overflow-hidden rounded-lg border border-[var(--color-border)] bg-white">
          {(tables ?? []).length === 0 ? (
            <p className="p-6 text-center text-sm text-[var(--color-muted)]">
              No tables yet. Add one above.
            </p>
          ) : (
            <table className="w-full text-sm">
              <thead className="bg-[var(--color-surface)] text-xs uppercase text-[var(--color-muted)]">
                <tr>
                  <th className="px-4 py-2 text-left">Name</th>
                  <th className="px-4 py-2 text-left">Seats</th>
                  <th className="px-4 py-2 text-left">Status</th>
                  <th className="px-4 py-2"></th>
                </tr>
              </thead>
              <tbody>
                {(tables ?? []).map((t) => (
                  <TableRow key={t.id} table={t} onChange={invalidate} getToken={getToken} />
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  )
}

function TableRow({
  table,
  onChange,
  getToken,
}: {
  table: Table
  onChange: () => void
  getToken: () => Promise<string | null>
}) {
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState(table.name)
  const [seats, setSeats] = useState(table.seats)

  const save = async () => {
    const token = await getToken()
    if (!token) return
    await updateTable(table.id, token, { name, seats })
    setEditing(false)
    onChange()
  }
  const reactivate = async () => {
    const token = await getToken()
    if (!token) return
    await updateTable(table.id, token, { isActive: true })
    onChange()
  }
  const disable = async () => {
    if (!confirm('Disable this table? Existing reservations stay, but it can\'t be booked.')) return
    const token = await getToken()
    if (!token) return
    await deactivateTable(table.id, token)
    onChange()
  }

  return (
    <tr className={`border-t border-[var(--color-border)] ${table.isActive ? '' : 'opacity-50'}`}>
      <td className="px-4 py-2">
        {editing ? (
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="rounded border border-[var(--color-border)] px-2 py-1 text-sm"
          />
        ) : (
          table.name
        )}
      </td>
      <td className="px-4 py-2">
        {editing ? (
          <input
            type="number"
            min={1}
            max={50}
            value={seats}
            onChange={(e) => setSeats(Number(e.target.value))}
            className="w-20 rounded border border-[var(--color-border)] px-2 py-1 text-sm"
          />
        ) : (
          table.seats
        )}
      </td>
      <td className="px-4 py-2">
        {table.isActive ? (
          <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs text-green-800">Active</span>
        ) : (
          <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600">Disabled</span>
        )}
      </td>
      <td className="px-4 py-2 text-right">
        {editing ? (
          <div className="flex justify-end gap-2">
            <button onClick={() => setEditing(false)} className="text-xs text-[var(--color-muted)]">
              Cancel
            </button>
            <button onClick={save} className="rounded bg-[var(--color-primary)] px-3 py-1 text-xs text-white">
              Save
            </button>
          </div>
        ) : (
          <div className="flex justify-end gap-2">
            <button onClick={() => setEditing(true)} className="text-xs text-[var(--color-muted)] underline">
              Edit
            </button>
            {table.isActive ? (
              <button onClick={disable} className="text-xs text-red-700 underline">
                Disable
              </button>
            ) : (
              <button onClick={reactivate} className="text-xs text-green-700 underline">
                Reactivate
              </button>
            )}
          </div>
        )}
      </td>
    </tr>
  )
}
