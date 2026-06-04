import { describe, it, expect } from 'vitest'
import { isDataTool } from './use-agent-chat'

describe('isDataTool', () => {
  it('treats storefront header/footer tools as data-modifying', () => {
    expect(isDataTool('UpdateStorefrontHeader')).toBe(true)
    expect(isDataTool('UpdateStorefrontFooter')).toBe(true)
  })
  it('still treats UpdateStorefront and Stage* as data-modifying', () => {
    expect(isDataTool('UpdateStorefront')).toBe(true)
    expect(isDataTool('StageCreateMenuItem')).toBe(true)
  })
  it('ignores read tools', () => {
    expect(isDataTool('GetStorefront')).toBe(false)
  })
})
