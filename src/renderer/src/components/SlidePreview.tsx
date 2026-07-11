import type { Slide } from '@shared/domain/draft'
import type { TemplateId } from '@shared/domain/settings'

/**
 * Renderer-side approximation of an exported slide. The authoritative render
 * used for PNG/PDF export lives in the main process (`slides/renderSlides.ts`);
 * this mirrors its layout closely for live editing feedback at 4:5.
 */
export function SlidePreview({
  slide,
  index,
  total,
  accent,
  template,
  authorName
}: {
  slide: Slide
  index: number
  total: number
  accent: string
  template: TemplateId
  authorName: string
}): JSX.Element {
  const isCover = slide.type === 'cover'
  const bg = template === 'bold' ? accent : template === 'editorial' ? '#0f172a' : '#ffffff'
  const fg = template === 'clean' ? '#0f172a' : '#ffffff'
  const muted = template === 'clean' ? '#64748b' : 'rgba(255,255,255,0.75)'

  return (
    <div
      className="relative flex flex-col justify-between overflow-hidden rounded-lg shadow-md"
      style={{ aspectRatio: '1080 / 1350', background: bg, color: fg }}
    >
      <div className="flex items-center justify-between p-5 text-xs" style={{ color: muted }}>
        <span>{authorName || 'Narrato'}</span>
        <span>
          {index + 1} / {total}
        </span>
      </div>

      <div className="flex flex-1 flex-col justify-center gap-3 px-6">
        {slide.accent && (
          <span
            className="text-xs font-semibold uppercase tracking-widest"
            style={{ color: template === 'clean' ? accent : fg }}
          >
            {slide.accent}
          </span>
        )}
        <h3
          className="font-bold leading-tight"
          style={{ fontSize: isCover ? '1.6rem' : '1.3rem' }}
        >
          {slide.title}
        </h3>
        {slide.body && (
          <p className="text-sm leading-relaxed" style={{ color: muted }}>
            {slide.body}
          </p>
        )}
      </div>

      <div className="p-5">
        <div
          className="h-1 w-16 rounded-full"
          style={{ background: template === 'clean' ? accent : '#ffffff' }}
        />
      </div>
    </div>
  )
}
