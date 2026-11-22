import { API_BASE_PATH } from '@/lib/config'
import axios, { isAxiosError } from 'axios'

const TOKEN_KEY = 'fishing-content-studio:token'

let unauthorizedRedirecting = false

export function getToken() {
  return localStorage.getItem(TOKEN_KEY)
}

export function setToken(token: string) {
  localStorage.setItem(TOKEN_KEY, token)
}

export function clearToken() {
  localStorage.removeItem(TOKEN_KEY)
}

export function isAuthLoginUrl(url: string | undefined) {
  if (!url) return false
  return /(?:^|\/)auth\/login(?:\?|$)/.test(url)
}

export function shouldRedirectToLogin(pathname: string) {
  return !pathname.startsWith('/login')
}

export function resetUnauthorizedRedirect() {
  unauthorizedRedirecting = false
}

export const apiClient = axios.create({
  baseURL: API_BASE_PATH,
  timeout: 20_000,
})

apiClient.interceptors.request.use((config) => {
  config.headers = config.headers ?? {}
  if (!(config.data instanceof FormData) && config.headers['Content-Type'] == null) {
    config.headers['Content-Type'] = 'application/json'
  }
  const token = getToken()
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

apiClient.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    if (isAxiosError(error) && error.response?.status === 401) {
      const url = error.config?.url
      if (!isAuthLoginUrl(url)) {
        clearToken()
        if (shouldRedirectToLogin(window.location.pathname) && !unauthorizedRedirecting) {
          unauthorizedRedirecting = true
          window.location.assign('/login')
        }
      }
    }
    throw new Error(readApiError(error))
  },
)

const STATUS_FALLBACK: Record<number, string> = {
  429: 'Gemini đang giới hạn tần suất. Thử lại sau.',
  502: 'Không kết nối được nhà cung cấp AI. Thử lại sau.',
  503: 'Gemini tạm thời không khả dụng. Thử lại sau.',
  504: 'Yêu cầu quá thời gian. Thử lại sau.',
}

export function formatApiClientError(error: unknown) {
  if (!isAxiosError(error)) {
    return error instanceof Error ? error.message : 'Request failed'
  }
  const payload = error.response?.data as { message?: string | string[] } | undefined
  const message = payload?.message
  if (Array.isArray(message)) return message.join(', ')
  if (typeof message === 'string' && message.length > 0) return message
  if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') {
    return 'Yêu cầu quá thời gian. Thử lại sau.'
  }
  const status = error.response?.status
  if (typeof status === 'number' && STATUS_FALLBACK[status]) return STATUS_FALLBACK[status]
  return error.message || 'Request failed'
}

function readApiError(error: unknown) {
  return formatApiClientError(error)
}

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const method = (options.method ?? 'GET').toUpperCase()
  const body = parseBody(options.body)
  const response = await apiClient.request<T>({
    url: path,
    method,
    data: body,
  })
  return response.data
}

function parseBody(body: BodyInit | null | undefined) {
  if (body == null) return undefined
  if (typeof body === 'string') {
    try {
      return JSON.parse(body) as unknown
    } catch {
      return body
    }
  }
  return body
}
