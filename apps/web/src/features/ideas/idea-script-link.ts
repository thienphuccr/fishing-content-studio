/** Paths and labels for Idea ↔ Script linking on the Ideas table. */
export function ideaScriptStatusLabel(scriptCount: number): string | null {
  if (scriptCount <= 0) return null
  if (scriptCount === 1) return 'Đã có 1 kịch bản'
  return `Đã có ${scriptCount} kịch bản`
}

export function ideaPublishedScriptLabel(scriptCount: number, publishedScriptCount: number): string | null {
  if (publishedScriptCount <= 0) return null
  if (scriptCount <= 1) return 'Đã có video đăng'
  return `Đã đăng ${publishedScriptCount}/${scriptCount} kịch bản`
}

export function ideaScriptViewPath(idea: {
  id: string
  scriptCount: number
  linkedScriptId?: string | null
}): string | null {
  if (idea.scriptCount === 1 && idea.linkedScriptId) {
    return `/scripts/${idea.linkedScriptId}`
  }
  if (idea.scriptCount > 1) {
    return `/scripts?ideaId=${encodeURIComponent(idea.id)}`
  }
  return null
}