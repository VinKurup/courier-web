import type { NewsletterDraft } from '#/lib/api'

interface Props {
  draft: NewsletterDraft
  sendError?: string | null
}

/**
 * Read-only newsletter preview: subject + sandboxed HTML body. Bar-staged, so
 * the commit ("Send") lives in the ConfirmStrip — this card has no buttons.
 */
export function NewsletterPreviewCard({ draft, sendError }: Props) {
  return (
    <div className="overflow-hidden rounded-lg border border-dashed border-[var(--color-primary)]/50 bg-white">
      <div className="border-b border-[var(--color-border)] px-4 py-3">
        <p className="text-[10px] uppercase tracking-wide text-[var(--color-muted)]">Subject</p>
        <p className="mt-0.5 text-sm font-semibold text-[var(--color-primary)]">{draft.subject}</p>
      </div>
      {/* Sandbox the agent HTML so template tweaks can't reach the dashboard origin. */}
      <iframe
        title="Newsletter preview"
        sandbox=""
        srcDoc={previewHtml(draft.bodyHtml)}
        className="block h-80 w-full border-0"
      />
      {sendError && (
        <div className="border-t border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-900">{sendError}</div>
      )}
    </div>
  )
}

function previewHtml(body: string): string {
  // Match the platform's outer wrap so the operator's preview looks like the
  // real send. The unsubscribe footer is appended server-side; we mirror it
  // here only as a visual placeholder so they can see the layout.
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f5f5f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;color:#222;">
<div style="max-width:560px;margin:0 auto;padding:24px;background:#fff;">
${body}
<hr style="border:none;border-top:1px solid #eee;margin:32px 0 16px;">
<p style="font-size:12px;color:#888;line-height:1.5;margin:0;">You're receiving this because you opted in to updates.<br>
<span style="color:#888;text-decoration:underline;">Unsubscribe</span> (added by the platform on send)</p>
</div></body></html>`
}
