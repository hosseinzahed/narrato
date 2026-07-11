import { lookup } from 'node:dns/promises'
import { isIP } from 'node:net'
import { AppError } from '@shared/errors'

const DEFAULT_TIMEOUT_MS = 15_000
const MAX_REDIRECTS = 5
const MAX_BODY_BYTES = 8 * 1024 * 1024 // 8 MiB

export interface FetchOptions {
  timeoutMs?: number
  maxBytes?: number
  accept?: string
}

export interface FetchTextResult {
  url: string
  status: number
  contentType: string
  body: string
}

/** True if an IP literal falls in a loopback/link-local/private/reserved range. */
export function isBlockedIp(ip: string): boolean {
  const kind = isIP(ip)
  if (kind === 4) {
    const parts = ip.split('.').map((n) => Number.parseInt(n, 10))
    const [a = 0, b = 0] = parts
    if (a === 0 || a === 10 || a === 127) return true
    if (a === 169 && b === 254) return true // link-local
    if (a === 172 && b >= 16 && b <= 31) return true
    if (a === 192 && b === 168) return true
    if (a === 100 && b >= 64 && b <= 127) return true // CGNAT
    if (a >= 224) return true // multicast / reserved
    return false
  }
  if (kind === 6) {
    const v = ip.toLowerCase()
    if (v === '::1' || v === '::') return true
    if (v.startsWith('fe80') || v.startsWith('fc') || v.startsWith('fd')) return true
    if (v.startsWith('::ffff:')) return isBlockedIp(v.slice(7)) // IPv4-mapped
    return false
  }
  return false
}

async function assertPublicHost(hostname: string): Promise<void> {
  const host = hostname.replace(/^\[|\]$/g, '')
  if (isIP(host)) {
    if (isBlockedIp(host)) {
      throw new AppError('BLOCKED_URL', 'Refusing to fetch a private or loopback address')
    }
    return
  }
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local')) {
    throw new AppError('BLOCKED_URL', 'Refusing to fetch a local hostname')
  }
  let records: { address: string }[]
  try {
    records = await lookup(host, { all: true })
  } catch {
    throw new AppError('NETWORK', `Could not resolve host: ${host}`)
  }
  if (records.length === 0 || records.some((r) => isBlockedIp(r.address))) {
    throw new AppError('BLOCKED_URL', 'Host resolves to a private or loopback address')
  }
}

function assertHttpUrl(raw: string): URL {
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    throw new AppError('VALIDATION', `Invalid URL: ${raw}`)
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new AppError('BLOCKED_URL', 'Only http(s) URLs are allowed')
  }
  return url
}

/**
 * SSRF-guarded text fetch. Validates every hop (scheme + resolved IP), follows a
 * bounded number of redirects manually, enforces a timeout, and caps body size.
 */
export async function fetchText(
  rawUrl: string,
  options: FetchOptions = {}
): Promise<FetchTextResult> {
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS
  const maxBytes = options.maxBytes ?? MAX_BODY_BYTES

  let currentUrl = assertHttpUrl(rawUrl)
  for (let redirect = 0; redirect <= MAX_REDIRECTS; redirect++) {
    await assertPublicHost(currentUrl.hostname)

    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    let response: Response
    try {
      response = await fetch(currentUrl, {
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'user-agent': 'Narrato/0.1 (+https://github.com/hosseinzahed/narrato)',
          accept:
            options.accept ??
            'text/html,application/xhtml+xml,application/xml,text/plain;q=0.9'
        }
      })
    } catch (error) {
      clearTimeout(timer)
      if (controller.signal.aborted) {
        throw new AppError('TIMEOUT', `Request timed out: ${currentUrl.href}`)
      }
      throw new AppError('NETWORK', `Request failed: ${String(error)}`)
    }
    clearTimeout(timer)

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location')
      if (!location) throw new AppError('NETWORK', 'Redirect without a location header')
      currentUrl = assertHttpUrl(new URL(location, currentUrl).href)
      continue
    }

    if (!response.ok) {
      throw new AppError('NETWORK', `HTTP ${response.status} for ${currentUrl.href}`, {
        status: response.status
      })
    }

    const contentType = response.headers.get('content-type') ?? ''
    const declaredLength = Number.parseInt(response.headers.get('content-length') ?? '', 10)
    if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
      throw new AppError('TOO_LARGE', 'Response exceeds the maximum allowed size')
    }

    const buffer = await readCapped(response, maxBytes)
    return {
      url: currentUrl.href,
      status: response.status,
      contentType,
      body: buffer.toString('utf8')
    }
  }
  throw new AppError('NETWORK', 'Too many redirects')
}

async function readCapped(response: Response, maxBytes: number): Promise<Buffer> {
  if (!response.body) {
    const arr = Buffer.from(await response.arrayBuffer())
    if (arr.byteLength > maxBytes) {
      throw new AppError('TOO_LARGE', 'Response exceeds the maximum allowed size')
    }
    return arr
  }
  const reader = response.body.getReader()
  const chunks: Buffer[] = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    if (value) {
      total += value.byteLength
      if (total > maxBytes) {
        await reader.cancel()
        throw new AppError('TOO_LARGE', 'Response exceeds the maximum allowed size')
      }
      chunks.push(Buffer.from(value))
    }
  }
  return Buffer.concat(chunks)
}
