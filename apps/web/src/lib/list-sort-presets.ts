export const LIST_SORT_PRESET_IDS = ['created-desc', 'created-asc', 'updated-desc'] as const
export type ListSortPresetId = (typeof LIST_SORT_PRESET_IDS)[number]

export const LIST_SORT_PRESET_LABEL: Record<ListSortPresetId, string> = {
  'created-desc': 'Ngày tạo: Mới nhất',
  'created-asc': 'Ngày tạo: Cũ nhất',
  'updated-desc': 'Ngày cập nhật: Gần nhất',
}

export const DEFAULT_LIST_SORT_PRESET: ListSortPresetId = 'created-desc'

export function listSortFromPreset(preset: ListSortPresetId): {
  sort: 'createdAt' | 'updatedAt'
  order: 'asc' | 'desc'
} {
  switch (preset) {
    case 'created-asc':
      return { sort: 'createdAt', order: 'asc' }
    case 'updated-desc':
      return { sort: 'updatedAt', order: 'desc' }
    default:
      return { sort: 'createdAt', order: 'desc' }
  }
}