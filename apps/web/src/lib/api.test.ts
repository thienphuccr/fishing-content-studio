import { API_BASE_PATH, API_GLOBAL_PREFIX } from '@fcs/shared'
import { queryKeys } from '@/lib/query-keys'
import { compactParams } from '@/lib/params'
import { zodResolver } from '@hookform/resolvers/zod'
import { QueryClient } from '@tanstack/react-query'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { analyticsDateParams } from '@/features/analytics/api'
import axios from 'axios'
import {
  apiClient,
  formatApiClientError,
  isAuthApiPath,
  isAuthLoginUrl,
  isLlmApiPath,
  shouldRedirectToLogin,
} from './api'

describe('frontend Phase 1 stack', () => {
  it('points Axios at /api/v1', () => {
    expect(API_GLOBAL_PREFIX).toBe('api/v1')
    expect(API_BASE_PATH).toBe('/api/v1')
    expect(apiClient.defaults.baseURL).toBe('/api/v1')
  })

  it('creates a TanStack Query client', () => {
    const client = new QueryClient()
    expect(client).toBeInstanceOf(QueryClient)
  })

  it('wires Zod with React Hook Form resolvers', () => {
    const schema = z.object({
      email: z.string().min(1),
    })
    expect(typeof zodResolver(schema)).toBe('function')
  })

  it('uses feature query keys and omits empty params', () => {
    expect(queryKeys.dashboard).toEqual(['dashboard'])
    expect(queryKeys.ideas({ page: 1 })[0]).toBe('ideas')
    expect(queryKeys.analyticsSummary({ search: 'hook' })).toEqual(['analytics', 'summary', { search: 'hook' }])
    expect(compactParams({ search: '', page: 2, status: 'BACKLOG' })).toEqual({ page: 2, status: 'BACKLOG' })
    expect(compactParams({ search: 'hook', from: '2026-01-01', page: 2 })).toEqual({
      search: 'hook',
      from: '2026-01-01',
      page: 2,
    })
  })

  it('converts analytics date filters from local calendar days to ISO', () => {
    expect(analyticsDateParams('', '')).toEqual({ from: undefined, to: undefined })
    expect(analyticsDateParams('2026-03-05', '2026-03-05')).toEqual({
      from: new Date('2026-03-05T00:00:00').toISOString(),
      to: new Date('2026-03-05T23:59:59').toISOString(),
    })
  })

  it('does not clear the session on a failed login 401', () => {
    expect(isAuthLoginUrl('/auth/login')).toBe(true)
    expect(isAuthLoginUrl('/auth/me')).toBe(false)
    expect(shouldRedirectToLogin('/ideas')).toBe(true)
    expect(shouldRedirectToLogin('/login')).toBe(false)
  })

  it('classifies auth vs LLM API paths', () => {
    expect(isAuthApiPath('/auth/login')).toBe(true)
    expect(isAuthApiPath('/auth/me')).toBe(true)
    expect(isLlmApiPath('/ideas/suggest')).toBe(true)
    expect(isLlmApiPath('/scripts/generate-draft')).toBe(true)
    expect(isLlmApiPath('/auth/login')).toBe(false)
  })

  it('maps HTTP and timeout errors to user-facing LLM messages', () => {
    const llm503 = new axios.AxiosError('fail', 'ERR_BAD_RESPONSE', { url: '/ideas/suggest', headers: new axios.AxiosHeaders() }, undefined, {
      status: 503,
      statusText: 'Service Unavailable',
      data: {},
      headers: {},
      config: { headers: new axios.AxiosHeaders(), url: '/ideas/suggest' },
    })
    expect(formatApiClientError(llm503)).toMatch(/tạm thời không khả dụng/i)
    expect(formatApiClientError(llm503)).toMatch(/Gemini/i)

    expect(
      formatApiClientError(
        new axios.AxiosError('fail', 'ERR_BAD_RESPONSE', { url: '/ideas/suggest', headers: new axios.AxiosHeaders() }, undefined, {
          status: 429,
          statusText: 'Too Many Requests',
          data: { message: 'Gemini đang giới hạn tần suất. Thử lại sau.' },
          headers: {},
          config: { headers: new axios.AxiosHeaders(), url: '/ideas/suggest' },
        }),
      ),
    ).toMatch(/giới hạn tần suất/i)
  })

  it('does not show Gemini/AI copy on auth login 502 (vite proxy when API down)', () => {
    const err = new axios.AxiosError('fail', 'ERR_BAD_RESPONSE', { url: '/auth/login', headers: new axios.AxiosHeaders() }, undefined, {
      status: 502,
      statusText: 'Bad Gateway',
      data: {},
      headers: {},
      config: { headers: new axios.AxiosHeaders(), url: '/auth/login' },
    })
    const text = formatApiClientError(err)
    expect(text).toMatch(/đăng nhập|máy chủ/i)
    expect(text).not.toMatch(/nhà cung cấp AI|Gemini/i)
  })

  it('maps auth network errors without masking as AI', () => {
    const err = new axios.AxiosError('Network Error', 'ERR_NETWORK', { url: '/auth/login', headers: new axios.AxiosHeaders() })
    expect(formatApiClientError(err)).toMatch(/đăng nhập|máy chủ/i)
    expect(formatApiClientError(err)).not.toMatch(/Gemini/i)
  })

  it('maps generic 502 to API unavailable, not AI', () => {
    const err = new axios.AxiosError('fail', 'ERR_BAD_RESPONSE', { url: '/ideas', headers: new axios.AxiosHeaders() }, undefined, {
      status: 502,
      statusText: 'Bad Gateway',
      data: {},
      headers: {},
      config: { headers: new axios.AxiosHeaders(), url: '/ideas' },
    })
    expect(formatApiClientError(err)).toMatch(/máy chủ API/i)
    expect(formatApiClientError(err)).not.toMatch(/nhà cung cấp AI/i)
  })

  it('does not call /workspace from frontend source', () => {
    const app = readFileSync(path.resolve(import.meta.dirname, '../app/App.tsx'), 'utf8')
    const api = readFileSync(path.resolve(import.meta.dirname, './api.ts'), 'utf8')
    expect(app).not.toContain('/workspace')
    expect(api).not.toContain('/workspace')
    expect(app).not.toContain('StudioPage')
  })
})
