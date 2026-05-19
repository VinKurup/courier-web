// Plain-language labels for backend enum values. The dashboard is restaurant-
// owner-facing, not developer-facing — never show "PICKED_UP" or "pending_dns"
// to a user. Look up here.

export type Tone = 'neutral' | 'success' | 'warning' | 'danger' | 'info'

export interface StatusLabel {
  label: string
  tone: Tone
}

import type {
  CustomDomainPhase,
  ReservationStatus,
  SubscriptionStatus,
} from './api'

type OrderStatus =
  | 'PENDING'
  | 'CONFIRMED'
  | 'PREPARING'
  | 'READY'
  | 'ASSIGNED'
  | 'PICKED_UP'
  | 'DELIVERED'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'REFUNDED'

export const ORDER_STATUS: Record<OrderStatus, StatusLabel> = {
  PENDING: { label: 'New', tone: 'warning' },
  CONFIRMED: { label: 'Confirmed', tone: 'info' },
  PREPARING: { label: 'Preparing', tone: 'info' },
  READY: { label: 'Ready', tone: 'info' },
  ASSIGNED: { label: 'Driver assigned', tone: 'info' },
  PICKED_UP: { label: 'Out for delivery', tone: 'info' },
  DELIVERED: { label: 'Delivered', tone: 'success' },
  COMPLETED: { label: 'Completed', tone: 'success' },
  CANCELLED: { label: 'Cancelled', tone: 'danger' },
  REFUNDED: { label: 'Refunded', tone: 'neutral' },
}

export const RESERVATION_STATUS: Record<ReservationStatus, StatusLabel> = {
  CONFIRMED: { label: 'Confirmed', tone: 'info' },
  SEATED: { label: 'Seated', tone: 'success' },
  COMPLETED: { label: 'Completed', tone: 'neutral' },
  CANCELLED: { label: 'Cancelled', tone: 'danger' },
  NO_SHOW: { label: 'No-show', tone: 'warning' },
}

export const SUBSCRIPTION_STATUS: Record<SubscriptionStatus, StatusLabel> = {
  TRIALING: { label: 'Trial', tone: 'info' },
  ACTIVE: { label: 'Active', tone: 'success' },
  PAST_DUE: { label: 'Past due', tone: 'danger' },
  CANCELED: { label: 'Canceled', tone: 'neutral' },
  UNPAID: { label: 'Unpaid', tone: 'danger' },
  INCOMPLETE: { label: 'Incomplete', tone: 'warning' },
  INCOMPLETE_EXPIRED: { label: 'Expired', tone: 'neutral' },
  PAUSED: { label: 'Paused', tone: 'neutral' },
}

// Custom domain phases are collapsed into owner-friendly language. The two
// "pending" phases both mean "we're setting it up, hang tight" — the operator
// doesn't need to know whether DNS or SSL is the current bottleneck.
export const CUSTOM_DOMAIN_PHASE: Record<CustomDomainPhase, StatusLabel> = {
  pending_dns: { label: 'Setting up your web address', tone: 'info' },
  pending_ssl: { label: 'Setting up your web address', tone: 'info' },
  active: { label: 'Live', tone: 'success' },
  error: { label: 'Needs attention', tone: 'danger' },
}

// Order status filter tabs — value is the enum, label is what we show.
export const ORDER_TAB_LABEL: Record<'ALL' | OrderStatus, string> = {
  ALL: 'All',
  PENDING: 'New',
  CONFIRMED: 'Confirmed',
  PREPARING: 'Preparing',
  READY: 'Ready',
  ASSIGNED: 'Driver assigned',
  PICKED_UP: 'Out for delivery',
  DELIVERED: 'Delivered',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
  REFUNDED: 'Refunded',
}
