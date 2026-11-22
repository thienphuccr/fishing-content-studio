export const UNNAMED_VIDEO_LABEL = 'Video chưa đặt tên'

/** Tên lưu khi tạo VideoJob (snapshot). */
export function resolveVideoTitleSnapshot(input: {
  ideaTitle?: string | null
  scriptTitle?: string | null
  footageName?: string | null
}): string {
  const idea = input.ideaTitle?.trim()
  if (idea) return idea
  const script = input.scriptTitle?.trim()
  if (script) return script
  const footage = input.footageName?.trim()
  if (footage) return footage
  return ''
}

/** Hiển thị Video Studio — ưu tiên snapshot trên job, không ghi đè lịch sử. */
export function resolveVideoDisplayTitle(input: {
  jobVideoTitle?: string | null
  ideaTitle?: string | null
  scriptTitle?: string | null
  footageName?: string | null
}): string {
  const job = input.jobVideoTitle?.trim()
  if (job) return job
  const resolved = resolveVideoTitleSnapshot({
    ideaTitle: input.ideaTitle,
    scriptTitle: input.scriptTitle,
    footageName: input.footageName,
  })
  return resolved || UNNAMED_VIDEO_LABEL
}