import type { Draft } from '@shared/domain/draft'

/**
 * Assembles the exact paste-ready caption from a draft: selected hook, body,
 * optional source link, and hashtags. This is what lands in caption.txt and on
 * the clipboard — no Markdown decoration.
 */
export function composeCaption(
  draft: Draft,
  sourceUrl: string,
  linkInPost: boolean
): string {
  const hook = draft.hookVariants[draft.selectedHookIndex] ?? draft.hookVariants[0] ?? ''
  const parts: string[] = []
  if (hook) parts.push(hook.trim())
  if (draft.caption.trim()) parts.push(draft.caption.trim())
  if (draft.cta.trim()) parts.push(draft.cta.trim())
  if (linkInPost) {
    parts.push(`Read the full article: ${sourceUrl}`)
  } else {
    parts.push('Link to the full article in the first comment.')
  }
  if (draft.hashtags.length > 0) {
    parts.push(draft.hashtags.map((h) => (h.startsWith('#') ? h : `#${h}`)).join(' '))
  }
  return parts.join('\n\n').slice(0, 3000)
}

/** Human-readable transcript (caption + slide-by-slide) for inspection. */
export function composeTranscript(draft: Draft, caption: string): string {
  const slides = draft.slides
    .map(
      (s, i) =>
        `## Slide ${i + 1} — ${s.type}\n\n**${s.title}**\n\n${s.body}${
          s.accent ? `\n\n_${s.accent}_` : ''
        }`
    )
    .join('\n\n')
  return `# Caption\n\n${caption}\n\n---\n\n# Slides\n\n${slides}\n`
}
