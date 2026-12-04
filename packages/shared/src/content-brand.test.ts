import { describe, expect, it } from 'vitest'
import { resolveContentBrand, resolveProductionEpisodeNumber } from './content-brand'

describe('resolveContentBrand', () => {
  it('keeps Fishing Lab for episodes 1–11', () => {
    expect(resolveContentBrand(5).id).toBe('fishing_lab')
    expect(resolveContentBrand(11).id).toBe('fishing_lab')
  })

  it('uses Fish & Tree for #12+ and when episode unknown', () => {
    expect(resolveContentBrand(12).id).toBe('fish_and_tree')
    expect(resolveContentBrand(null).id).toBe('fish_and_tree')
    expect(resolveContentBrand(undefined).id).toBe('fish_and_tree')
  })
})

describe('resolveProductionEpisodeNumber', () => {
  it('parses title when lab episode missing', () => {
    expect(resolveProductionEpisodeNumber(undefined, 'FT #12 — Oxy ao')).toBe(12)
    expect(resolveProductionEpisodeNumber(undefined, 'Fishing Lab #3 — Hook')).toBe(3)
  })
})