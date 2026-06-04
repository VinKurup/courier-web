import type { EngineAdapter, PendingChange } from './engine-adapter'

interface OneShotConfig<TDraft> {
  draft: TDraft | null
  isComposing: boolean
  /** True mid commit/send. */
  busy: boolean
  error: string | null
  submit: (text: string) => void
  tweak: (text: string) => void
  commit: () => void
  discard: () => void
  toPendingChange: (draft: TDraft) => PendingChange
  commitLabel?: string
  commitDetail?: string
}

/**
 * One-shot engine: text → one structured-output compose call → a single draft
 * proposal. No thread, no attachments. submit() re-composes as a tweak when a
 * draft is already pending, so iteration works without a chat thread (this is
 * what replaces the retired "Advanced" drawer). Wraps the existing composer
 * hooks (promo / loyalty / newsletter) behind the EngineAdapter shape.
 */
export function useOneShotEngine<TDraft>(config: OneShotConfig<TDraft>): EngineAdapter {
  const { draft } = config
  return {
    submit: (text: string) => (draft ? config.tweak(text) : config.submit(text)),
    status: config.isComposing ? 'working' : 'idle',
    replyText: null,
    threadMessages: [],
    pendingChanges: draft ? [config.toPendingChange(draft)] : [],
    error: config.error,
    confirm: config.commit,
    discard: config.discard,
    busy: config.busy,
    expandable: false,
    capabilities: { attachments: false },
    commitLabel: config.commitLabel,
    commitDetail: config.commitDetail,
  }
}
