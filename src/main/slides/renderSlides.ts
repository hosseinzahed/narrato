import type { Draft, Slide } from '@shared/domain/draft'
import type { Branding, TemplateId } from '@shared/domain/settings'

export const SLIDE_WIDTH = 1080
export const SLIDE_HEIGHT = 1350

interface TemplateTokens {
  bg: string
  fg: string
  muted: string
  accentText: string
  fontFamily: string
  titleWeight: number
}

function tokens(template: TemplateId, accent: string): TemplateTokens {
  const system =
    "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"
  switch (template) {
    case 'bold':
      return {
        bg: accent,
        fg: '#ffffff',
        muted: 'rgba(255,255,255,0.82)',
        accentText: '#ffffff',
        fontFamily: system,
        titleWeight: 800
      }
    case 'editorial':
      return {
        bg: '#faf7f2',
        fg: '#1b1b1b',
        muted: '#5c5850',
        accentText: accent,
        fontFamily: "Georgia, 'Times New Roman', serif",
        titleWeight: 700
      }
    case 'clean':
    default:
      return {
        bg: '#ffffff',
        fg: '#0f172a',
        muted: '#475569',
        accentText: accent,
        fontFamily: system,
        titleWeight: 700
      }
  }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function baseCss(t: TemplateTokens): string {
  return `
    * { margin: 0; padding: 0; box-sizing: border-box; }
    html, body { width: ${SLIDE_WIDTH}px; height: ${SLIDE_HEIGHT}px; }
    body { font-family: ${t.fontFamily}; -webkit-font-smoothing: antialiased; }
    .slide {
      width: ${SLIDE_WIDTH}px; height: ${SLIDE_HEIGHT}px;
      background: ${t.bg}; color: ${t.fg};
      display: flex; flex-direction: column; justify-content: space-between;
      padding: 96px 88px; position: relative; overflow: hidden;
    }
    .eyebrow { font-size: 30px; font-weight: 600; letter-spacing: 2px;
      text-transform: uppercase; color: ${t.accentText}; margin-bottom: 28px; }
    .title { font-size: 68px; line-height: 1.08; font-weight: ${t.titleWeight}; }
    .cover .title { font-size: 82px; }
    .body { font-size: 40px; line-height: 1.42; color: ${t.muted}; margin-top: 36px; }
    .footer { display: flex; align-items: center; justify-content: space-between;
      font-size: 28px; color: ${t.muted}; }
    .index { font-variant-numeric: tabular-nums; }
    .accentbar { position: absolute; top: 0; left: 0; width: 14px; height: 100%;
      background: ${t.accentText}; }
    .content { display: flex; flex-direction: column; justify-content: center; flex: 1; }
  `
}

/** Renders one slide to a full standalone HTML document (for PNG capture). */
export function renderSlideHtml(
  slide: Slide,
  index: number,
  total: number,
  template: TemplateId,
  branding: Branding
): string {
  const t = tokens(template, branding.accentColor)
  return `<!doctype html><html><head><meta charset="utf-8">
    <style>${baseCss(t)}</style></head><body>
    ${slideMarkup(slide, index, total, branding)}
    </body></html>`
}

/** Renders all slides as paginated pages in one document (for printToPDF). */
export function renderDeckHtml(
  draft: Draft,
  template: TemplateId,
  branding: Branding
): string {
  const t = tokens(template, branding.accentColor)
  const pages = draft.slides
    .map((s, i) => slideMarkup(s, i, draft.slides.length, branding))
    .join('\n')
  return `<!doctype html><html><head><meta charset="utf-8">
    <style>
      ${baseCss(t)}
      @page { size: ${SLIDE_WIDTH}px ${SLIDE_HEIGHT}px; margin: 0; }
      .slide { page-break-after: always; break-after: page; }
      .slide:last-child { page-break-after: auto; break-after: auto; }
    </style></head><body>${pages}</body></html>`
}

function slideMarkup(slide: Slide, index: number, total: number, branding: Branding): string {
  const isCover = slide.type === 'cover'
  const author = branding.authorName ? escapeHtml(branding.authorName) : ''
  const handle = branding.authorHandle ? escapeHtml(branding.authorHandle) : ''
  const eyebrow = slide.accent ? escapeHtml(slide.accent) : isCover ? '' : escapeHtml(slide.type)
  return `
    <section class="slide ${escapeHtml(slide.type)}${isCover ? ' cover' : ''}">
      <div class="accentbar"></div>
      <div class="content">
        ${eyebrow ? `<div class="eyebrow">${eyebrow}</div>` : ''}
        <h1 class="title">${escapeHtml(slide.title)}</h1>
        ${slide.body ? `<p class="body">${escapeHtml(slide.body)}</p>` : ''}
      </div>
      <div class="footer">
        <span>${author}${handle ? ` · ${handle}` : ''}</span>
        <span class="index">${index + 1} / ${total}</span>
      </div>
    </section>`
}
