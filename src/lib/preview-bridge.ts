import type { Storefront } from './api'

/** iframe → dashboard: "I'm mounted and listening, push me the current draft." */
export const PREVIEW_READY = 'storefront:preview-ready'
/** dashboard → iframe: here is the latest draft content to render. */
export const PREVIEW_UPDATE = 'storefront:preview-update'

export interface StorefrontPreviewContent {
  theme?: Storefront['theme']
  sections?: Storefront['sections']
  header?: Storefront['header']
  footer?: Storefront['footer']
  seoTitle?: Storefront['seoTitle']
  seoDescription?: Storefront['seoDescription']
  faviconUrl?: Storefront['faviconUrl']
}

/** The subset of the storefront the preview iframe renders. */
export function storefrontPreviewContent(sf: Storefront): StorefrontPreviewContent {
  return {
    theme: sf.theme,
    sections: sf.sections,
    header: sf.header,
    footer: sf.footer,
    seoTitle: sf.seoTitle,
    seoDescription: sf.seoDescription,
    faviconUrl: sf.faviconUrl,
  }
}

/** True only for a well-formed ready handshake from the expected storefront origin. */
export function isPreviewReadyMessage(e: MessageEvent, expectedOrigin: string | null): boolean {
  if (!expectedOrigin || e.origin !== expectedOrigin) return false
  const data = e.data as { type?: unknown } | null
  return typeof data === 'object' && data !== null && data.type === PREVIEW_READY
}
