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

/** JWT auth — không liên quan LLM/Gemini/ảnh. */
export function isAuthApiPath(url: string | undefined) {
  if (!url) return false
  return /(?:^|\/)auth\//.test(url)
}

/** Endpoint gọi Gemini/LLM — giữ thông báo lỗi AI có chủ đích. */
export function isLlmApiPath(url: string | undefined) {
  if (!url) return false
  return /(?:^|\/)(ideas\/suggest|ideas\/from-suggestion|scripts\/generate-draft)/.test(url)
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
    const message = readApiError(error)
    const err = new Error(message) as Error & ApiErrorDetails
    Object.assign(err, readApiErrorDetails(error))
    throw err
  },
)

const GENERIC_STATUS_FALLBACK: Record<number, string> = {
  429: 'Quá nhiều yêu cầu. Thử lại sau.',
  502: 'Máy chủ API không phản hồi. Kiểm tra backend đang chạy rồi thử lại.',
  503: 'Dịch vụ tạm thời không khả dụng. Thử lại sau.',
  504: 'Yêu cầu quá thời gian. Thử lại sau.',
}

const AUTH_STATUS_FALLBACK: Record<number, string> = {
  502: 'Không kết nối được máy chủ đăng nhập. Kiểm tra API (npm run dev:api) rồi thử lại.',
  503: 'Dịch vụ đăng nhập tạm thời không khả dụng. Thử lại sau.',
  504: 'Đăng nhập quá thời gian. Thử lại sau.',
}

const LLM_STATUS_FALLBACK: Record<number, string> = {
  429: 'Gemini đang giới hạn tần suất. Thử lại sau.',
  502: 'Không kết nối được nhà cung cấp AI. Thử lại sau.',
  503: 'Gemini tạm thời không khả dụng. Thử lại sau.',
  504: 'Yêu cầu quá thời gian. Thử lại sau.',
}

function statusFallbackForUrl(status: number, url: string | undefined): string | undefined {
  const table = isAuthApiPath(url)
    ? AUTH_STATUS_FALLBACK
    : isLlmApiPath(url)
      ? LLM_STATUS_FALLBACK
      : GENERIC_STATUS_FALLBACK
  return table[status]
}

export function formatApiClientError(error: unknown) {
  if (!isAxiosError(error)) {
    return error instanceof Error ? error.message : 'Request failed'
  }
  const requestUrl = error.config?.url
  const payload = error.response?.data as { message?: string | string[] } | undefined
  const message = payload?.message
  if (Array.isArray(message)) return message.join(', ')
  if (typeof message === 'string' && message.length > 0) return message
  if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') {
    if (isAuthApiPath(requestUrl)) return AUTH_STATUS_FALLBACK[504] ?? 'Đăng nhập quá thời gian. Thử lại sau.'
    if (isLlmApiPath(requestUrl)) return LLM_STATUS_FALLBACK[504] ?? 'Yêu cầu quá thời gian. Thử lại sau.'
    return GENERIC_STATUS_FALLBACK[504]
  }
  if (!error.response && (error.code === 'ERR_NETWORK' || /network/i.test(error.message))) {
    if (isAuthApiPath(requestUrl)) {
      return 'Không kết nối được máy chủ đăng nhập. Kiểm tra API đang chạy (cổng 3001).'
    }
    return 'Không kết nối được máy chủ API. Kiểm tra backend đang chạy.'
  }
  const status = error.response?.status
  if (typeof status === 'number') {
    const fallback = statusFallbackForUrl(status, requestUrl)
    if (fallback) return fallback
  }
  return error.message || 'Request failed'
}

export type ApiErrorDetails = {
  recoveryId?: string
  stage?: string
  errorCode?: string
}

export function readApiErrorDetails(error: unknown): ApiErrorDetails {
  if (!isAxiosError(error)) return {}
  const data = error.response?.data as Record<string, unknown> | undefined
  if (!data) return {}
  return {
    recoveryId: typeof data.recoveryId === 'string' ? data.recoveryId : undefined,
    stage: typeof data.stage === 'string' ? data.stage : undefined,
    errorCode: typeof data.errorCode === 'string' ? data.errorCode : undefined,
  }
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
