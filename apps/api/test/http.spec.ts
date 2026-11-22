import { describe, expect, it } from 'vitest'
import { API_GLOBAL_PREFIX, corsOrigins, getPort, isAllowedOrigin } from '../src/common/http'

describe('API http config', () => {
  it('uses the v1 global prefix', () => {
    expect(API_GLOBAL_PREFIX).toBe('api/v1')
  })

  it('reads PORT from the environment', () => {
    const previous = process.env.PORT
    process.env.PORT = '3001'
    expect(getPort()).toBe(3001)
    if (previous === undefined) delete process.env.PORT
    else process.env.PORT = previous
  })

  it('defaults to 3001 when PORT is unset', () => {
    const previous = process.env.PORT
    delete process.env.PORT
    expect(getPort()).toBe(3001)
    if (previous === undefined) delete process.env.PORT
    else process.env.PORT = previous
  })

  it('parses WEB_ORIGIN as a single origin or a comma-separated list', () => {
    const previous = process.env.WEB_ORIGIN
    delete process.env.WEB_ORIGIN
    expect(corsOrigins()).toEqual(['http://localhost:5173', 'http://localhost:5174'])
    process.env.WEB_ORIGIN = 'https://studio.fishinglab.vn'
    expect(corsOrigins()).toBe('https://studio.fishinglab.vn')
    process.env.WEB_ORIGIN = 'http://localhost:5173, http://localhost:5174'
    expect(corsOrigins()).toEqual(['http://localhost:5173', 'http://localhost:5174'])
    if (previous === undefined) delete process.env.WEB_ORIGIN
    else process.env.WEB_ORIGIN = previous
  })

  it('allows localhost defaults and ngrok tunnel origins', () => {
    const previous = process.env.WEB_ORIGIN
    delete process.env.WEB_ORIGIN
    expect(isAllowedOrigin(undefined)).toBe(true)
    expect(isAllowedOrigin('http://localhost:5173')).toBe(true)
    expect(isAllowedOrigin('https://abc123.ngrok-free.app')).toBe(true)
    expect(isAllowedOrigin('https://evil.example')).toBe(false)
    if (previous === undefined) delete process.env.WEB_ORIGIN
    else process.env.WEB_ORIGIN = previous
  })
})
