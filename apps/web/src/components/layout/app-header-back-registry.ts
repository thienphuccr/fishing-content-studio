export type AppHeaderBackConfig = {
  to: string
  label?: string
  ariaLabel?: string
}

/** Đường dẫn tuyệt đối hợp lệ cho Link; tránh relative resolve sai trên /scripts/:id. */
export function normalizeHeaderBackTo(to: string, fallback = '/scripts'): string {
  const trimmed = to.trim()
  if (!trimmed || !trimmed.startsWith('/')) return fallback
  return trimmed
}

export function createAppHeaderBackRegistry() {
  let activeOwner: string | null = null
  let config: AppHeaderBackConfig | null = null

  return {
    get(): AppHeaderBackConfig | null {
      return config
    },
    getActiveOwner(): string | null {
      return activeOwner
    },
    register(ownerId: string, next: AppHeaderBackConfig) {
      activeOwner = ownerId
      config = next
    },
    clear(ownerId: string) {
      if (activeOwner !== ownerId) return
      activeOwner = null
      config = null
    },
  }
}