const AUTO_QA_KEY = 'fcs.production.autoImageQa'

export type AutoImageQaPrefs = {
  consented: boolean
  enabled: boolean
}

export function readAutoImageQaPrefs(): AutoImageQaPrefs {
  try {
    const raw = localStorage.getItem(AUTO_QA_KEY)
    if (!raw) return { consented: false, enabled: false }
    const parsed = JSON.parse(raw) as Partial<AutoImageQaPrefs>
    return {
      consented: Boolean(parsed.consented),
      enabled: Boolean(parsed.enabled),
    }
  } catch {
    return { consented: false, enabled: false }
  }
}

export function saveAutoImageQaPrefs(next: AutoImageQaPrefs) {
  localStorage.setItem(AUTO_QA_KEY, JSON.stringify(next))
}

/** Lab #1–#11 và DRAFT: không auto Gemini (tránh đụng dữ liệu cũ). */
export function isAutoImageQaAllowedForScript(input: {
  status: string
  title: string
}): boolean {
  if (input.status === 'DRAFT') return false
  const m = /(?:fishing\s*lab|lab)\s*#?\s*(\d+)/i.exec(input.title)
  if (m) {
    const ep = Number(m[1])
    if (Number.isFinite(ep) && ep >= 1 && ep <= 11) return false
  }
  return true
}