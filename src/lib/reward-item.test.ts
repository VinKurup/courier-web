import { describe, it, expect } from 'vitest'
import { rewardItemId, type Order, type OrderItem } from './api'

const item = (over: Partial<OrderItem> & { id: string }): OrderItem => ({
  name: 'Item',
  quantity: 1,
  unitPriceInCents: 0,
  totalInCents: 0,
  ...over,
})

const order = (over: Partial<Order>): Order =>
  ({
    id: 'o1',
    orderNumber: 1,
    type: 'PICKUP',
    status: 'PENDING',
    customerName: 'Jo',
    customerPhone: '555',
    subtotalInCents: 1500,
    taxInCents: 0,
    deliveryFeeInCents: 0,
    tipInCents: 0,
    discountInCents: 0,
    totalInCents: 1500,
    refundedInCents: 0,
    createdAt: '2026-06-04T00:00:00Z',
    items: [],
    ...over,
  }) as Order

describe('rewardItemId', () => {
  it('returns undefined when nothing was redeemed', () => {
    const o = order({
      loyaltyPointsSpent: 0,
      items: [item({ id: 'a', totalInCents: 1500, unitPriceInCents: 1500 })],
    })
    expect(rewardItemId(o)).toBeUndefined()
  })

  it('matches the $0 reward line by its menu item', () => {
    const o = order({
      loyaltyPointsSpent: 200,
      loyaltyReward: { menuItemId: 'mi_free' },
      items: [
        item({ id: 'paid', menuItemId: 'mi_pho', totalInCents: 1500, unitPriceInCents: 1500 }),
        item({ id: 'free', menuItemId: 'mi_free', totalInCents: 0 }),
      ],
    })
    expect(rewardItemId(o)).toBe('free')
  })

  it('picks the free line, not a paid line of the same menu item', () => {
    const o = order({
      loyaltyPointsSpent: 200,
      loyaltyReward: { menuItemId: 'mi_gb' },
      items: [
        item({ id: 'paid-gb', menuItemId: 'mi_gb', totalInCents: 500, unitPriceInCents: 500 }),
        item({ id: 'free-gb', menuItemId: 'mi_gb', totalInCents: 0 }),
      ],
    })
    expect(rewardItemId(o)).toBe('free-gb')
  })

  it('falls back to the sole $0 line when the reward menu item was deleted', () => {
    const o = order({
      loyaltyPointsSpent: 200,
      loyaltyReward: { menuItemId: null },
      items: [
        item({ id: 'paid', menuItemId: 'mi_pho', totalInCents: 1500, unitPriceInCents: 1500 }),
        item({ id: 'free', menuItemId: null, totalInCents: 0 }),
      ],
    })
    expect(rewardItemId(o)).toBe('free')
  })

  it('tags nothing when the $0 line is ambiguous and unmatchable', () => {
    const o = order({
      loyaltyPointsSpent: 200,
      loyaltyReward: { menuItemId: null },
      items: [
        item({ id: 'free-a', menuItemId: 'mi_a', totalInCents: 0 }),
        item({ id: 'free-b', menuItemId: 'mi_b', totalInCents: 0 }),
      ],
    })
    expect(rewardItemId(o)).toBeUndefined()
  })
})
