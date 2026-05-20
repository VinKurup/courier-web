/**
 * Translates MCP tool names into business-owner-facing language.
 *
 * Each tool maps to a {@link ToolDescriptor} that produces three phrasings:
 * inflight ("Adding "Margherita Pizza"…"), done ("Added Margherita Pizza"),
 * and a friendlier error fallback. The descriptor's `kind` controls whether
 * the agent UI renders a change row (write), only a transient status
 * (read), or defers to a custom interactive card (interactive).
 *
 * Backend arg keys are snake_case (price_in_cents, item_id, …).
 */

export type ToolKind = 'read' | 'write' | 'interactive'

type Args = Record<string, unknown> | undefined | null

export interface ToolDescriptor {
  kind: ToolKind
  inflight: (args: Args) => string
  done?: (args: Args, result: unknown) => string
  error?: (args: Args) => string
}

const str = (v: unknown): string | undefined =>
  typeof v === 'string' && v.length > 0 ? v : undefined

const arr = (v: unknown): unknown[] | undefined =>
  Array.isArray(v) ? v : undefined

const quoted = (s: string | undefined, fallback: string): string =>
  s ? `"${s}"` : fallback

const countLabel = (n: number, singular: string, plural?: string): string =>
  `${n} ${n === 1 ? singular : plural ?? `${singular}s`}`

const TOOLS: Record<string, ToolDescriptor> = {
  // ── Menu: categories ─────────────────────────────────────────────
  ListMenuCategories: {
    kind: 'read',
    inflight: () => 'Looking at your menu…',
  },
  CreateMenuCategory: {
    kind: 'write',
    inflight: (a) => `Adding category ${quoted(str(a?.name), '')}…`.trim(),
    done: (a) => `Added category ${quoted(str(a?.name), '')}`.trim(),
    error: (a) => `Couldn't add category ${quoted(str(a?.name), '')}`.trim(),
  },
  UpdateMenuCategory: {
    kind: 'write',
    inflight: (a) => `Updating category ${quoted(str(a?.name), '')}…`.trim(),
    done: (a) => `Updated category ${quoted(str(a?.name), 'settings')}`.trim(),
    error: () => `Couldn't update that category`,
  },
  DeleteMenuCategory: {
    kind: 'write',
    inflight: () => 'Removing category…',
    done: () => 'Removed category',
    error: () => `Couldn't remove that category`,
  },

  // ── Menu: items ──────────────────────────────────────────────────
  ListMenuItems: {
    kind: 'read',
    inflight: () => 'Looking at your menu items…',
  },
  CreateMenuItem: {
    kind: 'write',
    inflight: (a) => `Adding ${quoted(str(a?.name), 'a new item')}…`,
    done: (a) => `Added ${quoted(str(a?.name), 'a new item')}`,
    error: (a) => `Couldn't add ${quoted(str(a?.name), 'that item')}`,
  },
  UpdateMenuItem: {
    kind: 'write',
    inflight: (a) => `Updating ${quoted(str(a?.name), 'an item')}…`,
    done: (a) => `Updated ${quoted(str(a?.name), 'an item')}`,
    error: () => `Couldn't update that item`,
  },
  AssignItemToCategories: {
    kind: 'write',
    inflight: () => 'Filing item under its categories…',
    done: (a) => {
      const n = arr(a?.category_ids)?.length ?? 0
      return n > 0 ? `Filed item under ${countLabel(n, 'category', 'categories')}` : 'Filed item'
    },
    error: () => `Couldn't update categories for that item`,
  },

  // ── Menu: modifiers ──────────────────────────────────────────────
  ListModifierGroups: {
    kind: 'read',
    inflight: () => 'Looking at your modifiers…',
  },
  CreateModifierGroup: {
    kind: 'write',
    inflight: (a) => `Adding option group ${quoted(str(a?.name), '')}…`.trim(),
    done: (a) => `Added option group ${quoted(str(a?.name), '')}`.trim(),
    error: () => `Couldn't add that option group`,
  },
  UpdateModifierGroup: {
    kind: 'write',
    inflight: () => 'Updating option group…',
    done: (a) => `Updated option group ${quoted(str(a?.name), '')}`.trim(),
    error: () => `Couldn't update that option group`,
  },
  AddModifier: {
    kind: 'write',
    inflight: (a) => `Adding option ${quoted(str(a?.name), '')}…`.trim(),
    done: (a) => `Added option ${quoted(str(a?.name), '')}`.trim(),
    error: () => `Couldn't add that option`,
  },
  UpdateModifier: {
    kind: 'write',
    inflight: () => 'Updating option…',
    done: (a) => `Updated option ${quoted(str(a?.name), '')}`.trim(),
    error: () => `Couldn't update that option`,
  },
  AttachModifierGroupToItems: {
    kind: 'write',
    inflight: () => 'Attaching options to items…',
    done: (a) => {
      const n = arr(a?.item_ids)?.length ?? 0
      return n > 0 ? `Attached options to ${countLabel(n, 'item')}` : 'Attached options'
    },
    error: () => `Couldn't attach those options`,
  },

  // ── Menu ingestion (interactive) ─────────────────────────────────
  IngestMenuFromUrl: {
    kind: 'interactive',
    inflight: () => 'Reading menu from the link…',
  },
  IngestMenuFromPdf: {
    kind: 'interactive',
    inflight: () => 'Reading your PDF menu…',
  },
  IngestMenuFromImage: {
    kind: 'interactive',
    inflight: () => 'Reading your menu photo…',
  },
  GetMenuIngestionJob: {
    kind: 'read',
    inflight: () => 'Checking ingestion progress…',
  },
  ApplyMenuIngestionDraft: {
    kind: 'write',
    inflight: () => 'Importing menu…',
    done: () => 'Imported menu from your file',
    error: () => `Couldn't finish importing the menu`,
  },

  // ── Restaurant / hours ───────────────────────────────────────────
  ListRestaurants: {
    kind: 'read',
    inflight: () => 'Looking up your restaurant…',
  },
  UpdateRestaurant: {
    kind: 'write',
    inflight: () => 'Updating restaurant details…',
    done: () => 'Updated restaurant details',
    error: () => `Couldn't update those details`,
  },
  ListOperatingHours: {
    kind: 'read',
    inflight: () => 'Looking at your hours…',
  },
  SetOperatingHours: {
    kind: 'write',
    inflight: () => 'Saving your hours…',
    done: () => 'Updated operating hours',
    error: () => `Couldn't save those hours`,
  },

  // ── Storefront ───────────────────────────────────────────────────
  GetStorefront: {
    kind: 'read',
    inflight: () => 'Looking at your storefront…',
  },
  UpdateStorefront: {
    kind: 'write',
    inflight: () => 'Designing your storefront…',
    done: () => 'Updated your storefront',
    error: () => `Couldn't save those storefront changes`,
  },
  UpdateStorefrontHeader: {
    kind: 'write',
    inflight: () => 'Updating the header…',
    done: () => 'Updated your header',
    error: () => `Couldn't update the header`,
  },
  UpdateStorefrontFooter: {
    kind: 'write',
    inflight: () => 'Updating the footer…',
    done: () => 'Updated your footer',
    error: () => `Couldn't update the footer`,
  },
  ConnectCustomDomain: {
    kind: 'write',
    inflight: (a) => `Connecting ${str(a?.domain) ?? 'your domain'}…`,
    done: (a) => `Connected ${str(a?.domain) ?? 'your domain'}`,
    error: () => `Couldn't connect that domain`,
  },
  CheckCustomDomainStatus: {
    kind: 'read',
    inflight: () => 'Checking your domain…',
  },
  DisconnectCustomDomain: {
    kind: 'write',
    inflight: () => 'Disconnecting your domain…',
    done: () => 'Disconnected your domain',
    error: () => `Couldn't disconnect that domain`,
  },
  IngestSiteFromUrl: {
    kind: 'interactive',
    inflight: () => 'Studying that site for inspiration…',
  },
  GetIngestionJob: {
    kind: 'read',
    inflight: () => 'Checking progress…',
  },
  ApplyIngestedDraft: {
    kind: 'write',
    inflight: () => 'Applying the new design…',
    done: () => 'Applied the new design',
    error: () => `Couldn't apply that design`,
  },
  ListStorefrontAssets: {
    kind: 'read',
    inflight: () => 'Looking at your images…',
  },
  GetStorefrontAsset: {
    kind: 'read',
    inflight: () => 'Looking at that image…',
  },
  UploadImageFromUrl: {
    kind: 'write',
    inflight: () => 'Uploading the image…',
    done: () => 'Uploaded the image',
    error: () => `Couldn't upload that image`,
  },

  // ── Coupons / promos ─────────────────────────────────────────────
  ListCoupons: {
    kind: 'read',
    inflight: () => 'Looking at your offers…',
  },
  CreateCouponDraft: {
    kind: 'interactive',
    inflight: () => 'Drafting your offer…',
  },
  UpdateCouponDraft: {
    kind: 'interactive',
    inflight: () => 'Updating the draft offer…',
  },

  // ── Orders / delivery ────────────────────────────────────────────
  ListOrders: {
    kind: 'read',
    inflight: () => 'Looking at recent orders…',
  },
  GetOrder: {
    kind: 'read',
    inflight: () => 'Looking up that order…',
  },
  GetDeliveryQuote: {
    kind: 'read',
    inflight: () => 'Getting a delivery quote…',
  },
  GetDelivery: {
    kind: 'read',
    inflight: () => 'Checking delivery status…',
  },
  SubmitFeedback: {
    kind: 'write',
    inflight: () => 'Sending your feedback…',
    done: () => 'Sent your feedback',
    error: () => `Couldn't send that feedback`,
  },
}

const FALLBACK: ToolDescriptor = {
  kind: 'write',
  inflight: () => 'Working…',
  done: () => 'Done',
  error: () => `Something didn't work — try again`,
}

export function getToolDescriptor(name: string | undefined): ToolDescriptor {
  if (!name) return FALLBACK
  return TOOLS[name] ?? FALLBACK
}

export function getToolKind(name: string | undefined): ToolKind {
  return getToolDescriptor(name).kind
}

/**
 * Human-language status for a tool that is currently running.
 */
export function inflightLabel(name: string | undefined, args: Args): string {
  return getToolDescriptor(name).inflight(args)
}

/**
 * Human-language receipt for a completed tool call. Returns null for read
 * tools, which don't get persisted rows.
 */
export function changeRowLabel(
  name: string | undefined,
  args: Args,
  result: unknown,
  isError: boolean,
): string | null {
  const desc = getToolDescriptor(name)
  if (desc.kind === 'read') return null
  if (isError) return (desc.error ?? FALLBACK.error!)(args)
  return (desc.done ?? FALLBACK.done!)(args, result)
}
