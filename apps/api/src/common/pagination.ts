export const DEFAULT_PAGE = 1
export const DEFAULT_LIMIT = 20
export const MAX_LIMIT = 100

export type SortOrder = 'asc' | 'desc'

export interface PaginationMeta {
  page: number
  limit: number
  total: number
  totalPages: number
}

export function paginationArgs(page = DEFAULT_PAGE, limit = DEFAULT_LIMIT) {
  const rawLimit = typeof limit === 'number' && Number.isFinite(limit) ? limit : DEFAULT_LIMIT
  const rawPage = typeof page === 'number' && Number.isFinite(page) ? page : DEFAULT_PAGE
  const take = Math.min(Math.max(rawLimit, 1), MAX_LIMIT)
  const current = Math.max(rawPage, 1)
  return { skip: (current - 1) * take, take, page: current, limit: take }
}

export function paginated<T>(data: T[], total: number, page: number, limit: number) {
  return {
    data,
    pagination: {
      page,
      limit,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / limit),
    } satisfies PaginationMeta,
  }
}

export function orderByField<T extends string>(
  sort: string | undefined,
  allowed: readonly T[],
  fallback: T,
  order: SortOrder = 'desc',
): Record<T, SortOrder> {
  const field = allowed.includes(sort as T) ? (sort as T) : fallback
  return { [field]: order } as Record<T, SortOrder>
}

/** Sắp xếp có tie-breaker `id` cùng chiều — danh sách ổn định khi trường chính trùng. */
export function orderByFieldWithId<T extends string>(
  sort: string | undefined,
  allowed: readonly T[],
  fallback: T,
  order: SortOrder = 'desc',
): Array<Record<string, SortOrder>> {
  const field = allowed.includes(sort as T) ? (sort as T) : fallback
  const dir: SortOrder = order === 'asc' ? 'asc' : 'desc'
  return [{ [field]: dir }, { id: dir }]
}
