import { describe, it, expect } from 'vitest'
import {
  PREVIEW_READY,
  storefrontPreviewContent,
  isPreviewReadyMessage,
} from './preview-bridge'
import type { Storefront } from './api'

const sf: Storefront = {
  id: 's1',
  subdomain: 'acme',
  theme: { primaryColor: '#111' },
  sections: [{ id: 'hero', type: 'hero', props: {} }],
  header: { logoUrl: 'x' } as unknown as Storefront['header'],
  footer: { text: 'y' } as unknown as Storefront['footer'],
  seoTitle: 'T',
  seoDescription: 'D',
  faviconUrl: 'f',
  isLive: true,
  hasDraft: true,
}

describe('storefrontPreviewContent', () => {
  it('picks only the content fields', () => {
    expect(storefrontPreviewContent(sf)).toEqual({
      theme: sf.theme,
      sections: sf.sections,
      header: sf.header,
      footer: sf.footer,
      seoTitle: 'T',
      seoDescription: 'D',
      faviconUrl: 'f',
    })
  })
})

describe('isPreviewReadyMessage', () => {
  const ev = (origin: string, data: unknown) => ({ origin, data }) as MessageEvent
  it('accepts a ready message from the expected origin', () => {
    expect(isPreviewReadyMessage(ev('https://acme.example', { type: PREVIEW_READY }), 'https://acme.example')).toBe(true)
  })
  it('rejects a mismatched origin', () => {
    expect(isPreviewReadyMessage(ev('https://evil.example', { type: PREVIEW_READY }), 'https://acme.example')).toBe(false)
  })
  it('rejects when the expected origin is null', () => {
    expect(isPreviewReadyMessage(ev('https://acme.example', { type: PREVIEW_READY }), null)).toBe(false)
  })
  it('rejects the wrong message type', () => {
    expect(isPreviewReadyMessage(ev('https://acme.example', { type: 'other' }), 'https://acme.example')).toBe(false)
  })
})
