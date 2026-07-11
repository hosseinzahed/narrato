/**
 * Extracts a single JSON object from a model response that may include stray
 * prose or markdown code fences. Returns the parsed value or throws.
 */
export function parseModelJson(raw: string): unknown {
  const trimmed = raw.trim()

  // Strip a leading ```json / ``` fence and trailing fence if present.
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed)
  const candidate = fenced?.[1] ?? trimmed

  try {
    return JSON.parse(candidate)
  } catch {
    // Fall back to the first balanced {...} span.
    const span = firstJsonObject(candidate)
    if (span) return JSON.parse(span)
    throw new Error('Response did not contain valid JSON')
  }
}

function firstJsonObject(text: string): string | null {
  const start = text.indexOf('{')
  if (start === -1) return null
  let depth = 0
  let inString = false
  let escaped = false
  for (let i = start; i < text.length; i++) {
    const ch = text[i]
    if (inString) {
      if (escaped) escaped = false
      else if (ch === '\\') escaped = true
      else if (ch === '"') inString = false
      continue
    }
    if (ch === '"') inString = true
    else if (ch === '{') depth++
    else if (ch === '}') {
      depth--
      if (depth === 0) return text.slice(start, i + 1)
    }
  }
  return null
}
