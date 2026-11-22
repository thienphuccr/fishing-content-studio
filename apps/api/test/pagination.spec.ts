import { describe, expect, it } from 'vitest'
import { MAX_LIMIT, orderByField, paginated, paginationArgs } from '../src/common/pagination'

describe('pagination helpers', () => {
  it('clamps limit and page', () => {
    expect(paginationArgs(0, 0)).toEqual({ skip: 0, take: 1, page: 1, limit: 1 })
    expect(paginationArgs(2, 500).take).toBe(MAX_LIMIT)
    expect(paginationArgs(3, 10)).toEqual({ skip: 20, take: 10, page: 3, limit: 10 })
  })

  it('builds list metadata', () => {
    expect(paginated(['a'], 21, 2, 10).pagination).toEqual({
      page: 2,
      limit: 10,
      total: 21,
      totalPages: 3,
    })
  })

  it('only sorts by whitelisted fields', () => {
    expect(orderByField('userId', ['createdAt', 'title'] as const, 'createdAt', 'asc')).toEqual({
      createdAt: 'asc',
    })
    expect(orderByField('title', ['createdAt', 'title'] as const, 'createdAt', 'desc')).toEqual({
      title: 'desc',
    })
  })
})
