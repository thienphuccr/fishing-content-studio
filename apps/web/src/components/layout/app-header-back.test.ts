import { describe, expect, it } from 'vitest'
import { createAppHeaderBackRegistry, normalizeHeaderBackTo } from './app-header-back-registry'

describe('normalizeHeaderBackTo', () => {
  it('keeps absolute paths with query', () => {
    expect(normalizeHeaderBackTo('/scripts?ideaId=abc')).toBe('/scripts?ideaId=abc')
  })

  it('falls back for empty or relative paths', () => {
    expect(normalizeHeaderBackTo('')).toBe('/scripts')
    expect(normalizeHeaderBackTo('scripts')).toBe('/scripts')
    expect(normalizeHeaderBackTo('?ideaId=abc')).toBe('/scripts')
  })
})

describe('createAppHeaderBackRegistry', () => {
  it('clears only matching owner', () => {
    const reg = createAppHeaderBackRegistry()
    reg.register('a', { to: '/scripts' })
    reg.register('b', { to: '/ideas' })
    expect(reg.get()?.to).toBe('/ideas')
    reg.clear('a')
    expect(reg.get()?.to).toBe('/ideas')
    reg.clear('b')
    expect(reg.get()).toBeNull()
  })

  it('survives re-register from same owner on re-render', () => {
    const reg = createAppHeaderBackRegistry()
    const owner = 'page-1'
    reg.register(owner, { to: '/scripts' })
    reg.register(owner, { to: '/scripts?ideaId=x' })
    expect(reg.get()?.to).toBe('/scripts?ideaId=x')
    reg.clear(owner)
    expect(reg.get()).toBeNull()
  })
})