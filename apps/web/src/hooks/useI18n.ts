import { messages, type MessageKey } from '@/i18n/messages'
import { useCallback } from 'react'

export function useI18n() {
  const t = useCallback((key: MessageKey, vars?: Record<string, string | number>) => {
    let text: string = messages.vi[key] ?? key
    if (vars) {
      for (const [name, value] of Object.entries(vars)) {
        text = text.replaceAll(`{${name}}`, String(value))
      }
    }
    return text
  }, [])

  return { t, locale: 'vi' as const, intlLocale: 'vi-VN' }
}
