import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  type ReactNode,
} from 'react'
import { useChime } from '#/hooks/use-chime'

export interface OrderSummary {
  orderId: string
  restaurantId: string
  orderNumber: number
  customerName: string
  totalInCents: number
  createdAt: string
}

export interface ReservationSummary {
  reservationId: string
  restaurantId: string
  reservedAt: string
  partySize: number
  customerName: string
  /** Set when the guest changed/cancelled online; absent = new booking. */
  change?: 'RESCHEDULED' | 'CANCELLED'
}

interface State {
  orderQueue: OrderSummary[]
  reservationToasts: ReservationSummary[]
  soundEnabled: boolean
  snoozedUntil: number | null
}

type Action =
  | { type: 'enqueue-order'; order: OrderSummary }
  | { type: 'remove-order'; orderId: string }
  | { type: 'enqueue-reservation'; reservation: ReservationSummary }
  | { type: 'remove-reservation'; reservationId: string }
  | { type: 'enable-sound' }
  | { type: 'snooze' }
  | { type: 'clear-snooze' }

const SNOOZE_DURATION_MS = 5 * 60 * 1000
const SNOOZE_STORAGE_KEY = 'ryt:snoozedUntil'
const SOUND_STORAGE_KEY = 'ryt:soundEnabled'

// sessionStorage hydration — snooze survives accidental reload during the
// 5-minute window, clears on tab close. Past-due timestamps are discarded.
function readPersistedSnooze(): number | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.sessionStorage.getItem(SNOOZE_STORAGE_KEY)
    if (!raw) return null
    const ts = Number(raw)
    if (!Number.isFinite(ts) || ts <= Date.now()) return null
    return ts
  } catch {
    return null
  }
}

function writePersistedSnooze(snoozedUntil: number | null): void {
  if (typeof window === 'undefined') return
  try {
    if (snoozedUntil === null) {
      window.sessionStorage.removeItem(SNOOZE_STORAGE_KEY)
    } else {
      window.sessionStorage.setItem(SNOOZE_STORAGE_KEY, String(snoozedUntil))
    }
  } catch {
    // Storage may be unavailable (Safari private mode). Snooze still works in-memory.
  }
}

function readPersistedSoundEnabled(): boolean {
  if (typeof window === 'undefined') return false
  try {
    return window.localStorage.getItem(SOUND_STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

function writePersistedSoundEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return
  try {
    if (enabled) {
      window.localStorage.setItem(SOUND_STORAGE_KEY, '1')
    } else {
      window.localStorage.removeItem(SOUND_STORAGE_KEY)
    }
  } catch {
    // Storage may be unavailable (Safari private mode). Preference still works in-memory.
  }
}

const initialState: State = {
  orderQueue: [],
  reservationToasts: [],
  soundEnabled: readPersistedSoundEnabled(),
  snoozedUntil: readPersistedSnooze(),
}

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'enqueue-order': {
      if (state.orderQueue.some((o) => o.orderId === action.order.orderId)) return state
      return { ...state, orderQueue: [...state.orderQueue, action.order] }
    }
    case 'remove-order': {
      const next = state.orderQueue.filter((o) => o.orderId !== action.orderId)
      if (next.length === state.orderQueue.length) return state
      return { ...state, orderQueue: next }
    }
    case 'enqueue-reservation': {
      const idx = state.reservationToasts.findIndex(
        (r) => r.reservationId === action.reservation.reservationId,
      )
      if (idx !== -1) {
        // Same reservation again (e.g. new → guest changed it): show the
        // latest version in place rather than dropping the update.
        const current = state.reservationToasts[idx]
        if (
          current.change === action.reservation.change &&
          current.reservedAt === action.reservation.reservedAt &&
          current.partySize === action.reservation.partySize
        )
          return state
        const next = [...state.reservationToasts]
        next[idx] = action.reservation
        return { ...state, reservationToasts: next }
      }
      return {
        ...state,
        reservationToasts: [...state.reservationToasts, action.reservation],
      }
    }
    case 'remove-reservation': {
      const next = state.reservationToasts.filter(
        (r) => r.reservationId !== action.reservationId,
      )
      if (next.length === state.reservationToasts.length) return state
      return { ...state, reservationToasts: next }
    }
    case 'enable-sound':
      return { ...state, soundEnabled: true }
    case 'snooze':
      return { ...state, snoozedUntil: Date.now() + SNOOZE_DURATION_MS }
    case 'clear-snooze':
      return { ...state, snoozedUntil: null }
  }
}

interface Ctx extends State {
  enqueueOrder: (order: OrderSummary) => void
  removeOrder: (orderId: string) => void
  enqueueReservation: (reservation: ReservationSummary) => void
  removeReservation: (reservationId: string) => void
  enableSound: () => void
  snooze: () => void
  clearSnooze: () => void
  chime: ReturnType<typeof useChime>
}

const NotificationsContext = createContext<Ctx | null>(null)

export function NotificationsProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, initialState)
  const chime = useChime()

  useEffect(() => {
    writePersistedSnooze(state.snoozedUntil)
  }, [state.snoozedUntil])

  useEffect(() => {
    writePersistedSoundEnabled(state.soundEnabled)
  }, [state.soundEnabled])

  // Sound preference is restored from localStorage on load, but Safari/Chrome
  // autoplay rules require a user gesture before AudioContext can resume.
  // Attach a one-shot listener so the next interaction (anywhere) wakes it.
  useEffect(() => {
    if (!state.soundEnabled || chime.isReady()) return
    const wake = () => {
      void chime.ensureResumed()
    }
    window.addEventListener('pointerdown', wake, { once: true })
    window.addEventListener('keydown', wake, { once: true })
    return () => {
      window.removeEventListener('pointerdown', wake)
      window.removeEventListener('keydown', wake)
    }
  }, [state.soundEnabled, chime])

  const enqueueOrder = useCallback((order: OrderSummary) => {
    dispatch({ type: 'enqueue-order', order })
  }, [])
  const removeOrder = useCallback((orderId: string) => {
    dispatch({ type: 'remove-order', orderId })
  }, [])
  const enqueueReservation = useCallback((reservation: ReservationSummary) => {
    dispatch({ type: 'enqueue-reservation', reservation })
  }, [])
  const removeReservation = useCallback((reservationId: string) => {
    dispatch({ type: 'remove-reservation', reservationId })
  }, [])
  const enableSound = useCallback(() => dispatch({ type: 'enable-sound' }), [])
  const snooze = useCallback(() => dispatch({ type: 'snooze' }), [])
  const clearSnooze = useCallback(() => dispatch({ type: 'clear-snooze' }), [])

  const value = useMemo<Ctx>(
    () => ({
      ...state,
      enqueueOrder,
      removeOrder,
      enqueueReservation,
      removeReservation,
      enableSound,
      snooze,
      clearSnooze,
      chime,
    }),
    [
      state,
      enqueueOrder,
      removeOrder,
      enqueueReservation,
      removeReservation,
      enableSound,
      snooze,
      clearSnooze,
      chime,
    ],
  )

  return (
    <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>
  )
}

export function useNotifications(): Ctx {
  const ctx = useContext(NotificationsContext)
  if (!ctx) throw new Error('useNotifications must be used inside <NotificationsProvider>')
  return ctx
}
