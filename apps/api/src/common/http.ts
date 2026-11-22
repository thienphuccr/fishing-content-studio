export const API_GLOBAL_PREFIX = 'api/v1' as const
export const DEFAULT_WEB_ORIGIN = 'http://localhost:5173'
export const DEFAULT_WEB_ORIGINS = [DEFAULT_WEB_ORIGIN, 'http://localhost:5174'] as const

export function getPort(): number {
  const port = Number(process.env.PORT ?? 3001)
  if (!Number.isFinite(port) || port <= 0) {
    throw new Error('PORT must be a positive number')
  }
  return port
}

const TUNNEL_HOST_SUFFIXES = ['.ngrok-free.app', '.ngrok.app', '.ngrok-free.dev', '.ngrok.io']

export function corsOrigins(): string | string[] {
  const raw = process.env.WEB_ORIGIN
  if (!raw || raw.trim() === '') return [...DEFAULT_WEB_ORIGINS]
  const origins = raw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
  if (origins.length === 0) return [...DEFAULT_WEB_ORIGINS]
  return origins.length === 1 ? origins[0]! : origins
}

export function corsOriginList(): string[] {
  const value = corsOrigins()
  return typeof value === 'string' ? [value] : value
}

export function isTunnelOrigin(origin: string): boolean {
  try {
    const { hostname } = new URL(origin)
    return TUNNEL_HOST_SUFFIXES.some((suffix) => hostname.endsWith(suffix))
  } catch {
    return false
  }
}

export function isAllowedOrigin(origin: string | undefined): boolean {
  if (!origin) return true
  return corsOriginList().includes(origin) || isTunnelOrigin(origin)
}
