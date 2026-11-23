import { DRAFT_RECOVERY_RAW_MAX_CHARS } from './draft-recovery.constants'

export function scrubRecoveryRawText(text: string): string {
  const scrubbed = text
    .replace(/AIza[0-9A-Za-z\-_]{20,}/g, '[REDACTED_KEY]')
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED]')
    .replace(/GEMINI_API_KEY[=:]\s*\S+/gi, 'GEMINI_API_KEY=[REDACTED]')
  if (scrubbed.length <= DRAFT_RECOVERY_RAW_MAX_CHARS) return scrubbed
  return `${scrubbed.slice(0, DRAFT_RECOVERY_RAW_MAX_CHARS)}\n…[truncated]`
}