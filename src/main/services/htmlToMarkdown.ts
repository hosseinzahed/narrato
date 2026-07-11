import { JSDOM } from 'jsdom'

/**
 * Minimal, dependency-free HTML→Markdown converter for Readability output.
 * Handles the subset of elements Readability emits (headings, paragraphs,
 * lists, blockquotes, code, links, emphasis, images). Unknown elements degrade
 * gracefully to their text content.
 */
export function htmlToMarkdown(html: string, baseUrl: string): string {
  const { window } = new JSDOM(`<body>${html}</body>`, { url: baseUrl })
  const body = window.document.body
  const out = renderChildren(body).replace(/\n{3,}/g, '\n\n').trim()
  return out
}

const BLOCK = new Set([
  'P',
  'DIV',
  'SECTION',
  'ARTICLE',
  'HEADER',
  'FOOTER',
  'FIGURE',
  'FIGCAPTION'
])

function renderChildren(node: Node): string {
  let result = ''
  node.childNodes.forEach((child) => {
    result += renderNode(child)
  })
  return result
}

function renderNode(node: Node): string {
  if (node.nodeType === 3 /* TEXT_NODE */) {
    return (node.textContent ?? '').replace(/\s+/g, ' ')
  }
  if (node.nodeType !== 1 /* ELEMENT_NODE */) return ''

  const el = node as Element
  const tag = el.tagName

  switch (tag) {
    case 'H1':
      return `\n\n# ${inline(el)}\n\n`
    case 'H2':
      return `\n\n## ${inline(el)}\n\n`
    case 'H3':
      return `\n\n### ${inline(el)}\n\n`
    case 'H4':
    case 'H5':
    case 'H6':
      return `\n\n#### ${inline(el)}\n\n`
    case 'BR':
      return '\n'
    case 'HR':
      return '\n\n---\n\n'
    case 'STRONG':
    case 'B':
      return `**${inline(el)}**`
    case 'EM':
    case 'I':
      return `*${inline(el)}*`
    case 'CODE':
      return el.closest('pre') ? inline(el) : `\`${el.textContent ?? ''}\``
    case 'PRE': {
      const code = el.textContent ?? ''
      return `\n\n\`\`\`\n${code.replace(/\n+$/, '')}\n\`\`\`\n\n`
    }
    case 'A': {
      const raw = (el.getAttribute('href') ?? '').trim()
      // JSDOM resolves the `.href` property against the document base URL.
      const href = raw ? (el as HTMLAnchorElement).href || raw : ''
      const text = inline(el).trim()
      if (!href || !text) return text
      return `[${text}](${href})`
    }
    case 'IMG': {
      const alt = el.getAttribute('alt') ?? ''
      const raw = el.getAttribute('src') ?? ''
      const src = raw ? (el as HTMLImageElement).src || raw : ''
      return src ? `![${alt}](${src})` : ''
    }
    case 'UL':
      return `\n${renderList(el, false)}\n`
    case 'OL':
      return `\n${renderList(el, true)}\n`
    case 'BLOCKQUOTE':
      return `\n\n${inline(el)
        .trim()
        .split('\n')
        .map((line) => `> ${line}`)
        .join('\n')}\n\n`
    default: {
      const inner = renderChildren(el)
      return BLOCK.has(tag) ? `\n\n${inner}\n\n` : inner
    }
  }
}

function renderList(list: Element, ordered: boolean): string {
  const items = Array.from(list.children).filter((c) => c.tagName === 'LI')
  return items
    .map((li, index) => {
      const marker = ordered ? `${index + 1}.` : '-'
      const text = inline(li).trim().replace(/\n+/g, ' ')
      return `${marker} ${text}`
    })
    .join('\n')
}

/** Render inline content of an element, collapsing surrounding whitespace. */
function inline(el: Element): string {
  return renderChildren(el).replace(/[ \t]+/g, ' ')
}
