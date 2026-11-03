import { useCallback, useEffect, useRef } from 'react'
import { useAuth } from '@clerk/react'
import type { Socket } from 'socket.io-client'
import { disconnectSocket, getSocket } from '#/lib/socket'
import { useTabFlash } from '#/hooks/use-tab-flash'
import { useWakeLock } from '#/hooks/use-wake-lock'
import {
  useNotifications,
  type OrderSummary,
  type ReservationSummary,
} from './notifications-store'
import { OrderAcknowledgeModal } from './OrderAcknowledgeModal'
import { ReservationToastStack } from './ReservationToastStack'

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000'

interface OrderNewPayload {
  orderId: string
  restaurantId: string
  orderNumber: number
  customerName: string
  totalInCents: number
  createdAt: string
}

interface ReservationNewPayload {
  reservationId: string
  restaurantId: string
  reservedAt: string
  partySize: number
  customerName: string
  change?: 'RESCHEDULED' | 'CANCELLED'
}

interface CatchupResponse {
  pendingOrders: Array<{
    id: string
    restaurantId: string
    orderNumber: number
    customerName: string
    totalInCents: number
    createdAt: string
  }>
  unackedReservations: Array<{
    id: string
    restaurantId: string
    reservedAt: string
    partySize: number
    customerName: string
    status: string
    guestChangedAt: string | null
  }>
}

function isSnoozed(snoozedUntil: number | null): boolean {
  return snoozedUntil !== null && Date.now() < snoozedUntil
}

export function NotificationsHost() {
  const { isLoaded, isSignedIn, orgId, getToken } = useAuth()
  const {
    orderQueue,
    reservationToasts,
    soundEnabled,
    snoozedUntil,
    enqueueOrder,
    removeOrder,
    enqueueReservation,
    removeReservation,
    chime,
  } = useNotifications()

  useWakeLock()
  useTabFlash(orderQueue.length)

  const socketRef = useRef<Socket | null>(null)
  // Tracks whether we've ever connected. Used to distinguish "initial connect"
  // from "reconnect after a disconnect" so we only catch up after dropouts.
  const hasConnectedRef = useRef(false)

  // Refs so the socket effect doesn't need to re-subscribe each render.
  // Pure-function dispatchers + chime.playOnce are stable but values change.
  const enqueueOrderRef = useRef(enqueueOrder)
  const removeOrderRef = useRef(removeOrder)
  const enqueueReservationRef = useRef(enqueueReservation)
  const removeReservationRef = useRef(removeReservation)
  const playOnceRef = useRef(chime.playOnce)
  const soundGatedRef = useRef({ soundEnabled, snoozedUntil })
  useEffect(() => {
    enqueueOrderRef.current = enqueueOrder
    removeOrderRef.current = removeOrder
    enqueueReservationRef.current = enqueueReservation
    removeReservationRef.current = removeReservation
    playOnceRef.current = chime.playOnce
    soundGatedRef.current = { soundEnabled, snoozedUntil }
  }, [
    enqueueOrder,
    removeOrder,
    enqueueReservation,
    removeReservation,
    chime.playOnce,
    soundEnabled,
    snoozedUntil,
  ])

  // Fetch unacked items via REST. Used on initial connect AND every reconnect
  // so we never lose track of orders/reservations that arrived during a
  // network hiccup. The reducer dedupes by id, so repeat calls are safe.
  const fetchCatchup = useCallback(async () => {
    try {
      const token = await getToken()
      if (!token) return
      const res = await fetch(`${API_URL}/v1/notifications/pending`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      if (!res.ok) return
      const data = (await res.json()) as CatchupResponse
      data.pendingOrders.forEach((o) =>
        enqueueOrderRef.current({
          orderId: o.id,
          restaurantId: o.restaurantId,
          orderNumber: o.orderNumber,
          customerName: o.customerName,
          totalInCents: o.totalInCents,
          createdAt: String(o.createdAt),
        }),
      )
      data.unackedReservations.forEach((r) =>
        enqueueReservationRef.current({
          reservationId: r.id,
          restaurantId: r.restaurantId,
          reservedAt: String(r.reservedAt),
          partySize: r.partySize,
          customerName: r.customerName,
          change: r.guestChangedAt
            ? r.status === 'CANCELLED'
              ? 'CANCELLED'
              : 'RESCHEDULED'
            : undefined,
        }),
      )
    } catch {
      // Catch-up is best-effort; live events still arrive via socket.
    }
  }, [getToken])

  useEffect(() => {
    if (!isLoaded || !isSignedIn || !orgId) return

    const socket = getSocket(() => getToken())
    socketRef.current = socket

    const onConnect = () => {
      // Fire catch-up on every connect (initial + reconnect). New items
      // dedupe in the reducer; missed items from a dropout get filled in.
      void fetchCatchup()
      hasConnectedRef.current = true
    }
    const onOrderNew = (payload: OrderNewPayload) => {
      const order: OrderSummary = {
        orderId: payload.orderId,
        restaurantId: payload.restaurantId,
        orderNumber: payload.orderNumber,
        customerName: payload.customerName,
        totalInCents: payload.totalInCents,
        createdAt: String(payload.createdAt),
      }
      enqueueOrderRef.current(order)
    }
    const onOrderAcked = (payload: { orderId: string }) => {
      removeOrderRef.current(payload.orderId)
    }
    const onOrderCancelled = (payload: { orderId: string }) => {
      // If the modal is up for this order, silently drop it from the queue;
      // the order list page will show the cancelled status on its own.
      removeOrderRef.current(payload.orderId)
    }
    const onReservationNew = (payload: ReservationNewPayload) => {
      const reservation: ReservationSummary = {
        reservationId: payload.reservationId,
        restaurantId: payload.restaurantId,
        reservedAt: String(payload.reservedAt),
        partySize: payload.partySize,
        customerName: payload.customerName,
        change: payload.change,
      }
      enqueueReservationRef.current(reservation)
      // Gentle single chime — gated by the same sound-enabled + not-snoozed
      // check as order loops. Falls through silently when sound is muted.
      const { soundEnabled: se, snoozedUntil: su } = soundGatedRef.current
      if (se && !isSnoozed(su)) playOnceRef.current()
    }
    const onReservationAcked = (payload: { reservationId: string }) => {
      removeReservationRef.current(payload.reservationId)
    }

    socket.on('connect', onConnect)
    socket.on('order:new', onOrderNew)
    socket.on('order:acked', onOrderAcked)
    socket.on('order:cancelled', onOrderCancelled)
    socket.on('reservation:new', onReservationNew)
    socket.on('reservation:acked', onReservationAcked)
    if (!socket.connected) socket.connect()

    return () => {
      socket.off('connect', onConnect)
      socket.off('order:new', onOrderNew)
      socket.off('order:acked', onOrderAcked)
      socket.off('order:cancelled', onOrderCancelled)
      socket.off('reservation:new', onReservationNew)
      socket.off('reservation:acked', onReservationAcked)
    }
  }, [isLoaded, isSignedIn, orgId, getToken, fetchCatchup])

  useEffect(() => {
    if (isLoaded && !isSignedIn) {
      disconnectSocket()
      socketRef.current = null
      hasConnectedRef.current = false
    }
  }, [isLoaded, isSignedIn])

  useEffect(() => {
    const shouldPlay =
      soundEnabled && orderQueue.length > 0 && !isSnoozed(snoozedUntil)
    if (shouldPlay) {
      chime.playLoop()
    } else {
      chime.stop()
    }
  }, [soundEnabled, orderQueue.length, snoozedUntil, chime])

  const ackOrder = useCallback(
    (orderId: string) => {
      socketRef.current?.emit('ack:order', { orderId })
      removeOrder(orderId)
    },
    [removeOrder],
  )

  const ackReservation = useCallback(
    (reservationId: string) => {
      socketRef.current?.emit('ack:reservation', { reservationId })
      removeReservation(reservationId)
    },
    [removeReservation],
  )

  return (
    <>
      {orderQueue.length > 0 && (
        <OrderAcknowledgeModal
          order={orderQueue[0]}
          queueDepth={orderQueue.length}
          onAcknowledge={ackOrder}
        />
      )}
      <ReservationToastStack
        toasts={reservationToasts}
        onAcknowledge={ackReservation}
      />
    </>
  )
}
