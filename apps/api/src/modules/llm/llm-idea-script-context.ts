import { parseContentPillarFromNotes, resolveContentPillarForIdea } from '@fcs/shared'
import type { LlmDraftInput } from './llm.types'

export type IdeaRowForDraft = {
  title: string
  description: string | null
  contentAngle: string | null
  targetAudience: string | null
  category: string
  notes: string | null
}

/** Gói ngữ cảnh Idea cho prompt — không đổi API public. */
export function buildIdeaContextFromRow(
  idea: IdeaRowForDraft,
  topicOverride?: string,
): NonNullable<LlmDraftInput['ideaContext']> {
  const pillar = resolveContentPillarForIdea({ category: idea.category, notes: idea.notes ?? '' })
  const angleLine = idea.contentAngle?.trim().split(/\r?\n/)[0]?.trim() ?? ''
  return {
    title: idea.title.trim(),
    topicOverride: topicOverride?.trim() || undefined,
    hookLine: idea.description?.trim() || undefined,
    contentAngle: angleLine || undefined,
    targetAudience: idea.targetAudience?.trim() || undefined,
    pillar: pillar,
  }
}

export function formatIdeaContextForPrompt(ctx: NonNullable<LlmDraftInput['ideaContext']>): string {
  const lines = [
    'Bối cảnh Idea (bắt buộc bám đúng một vấn đề):',
    `- Vấn đề cốt lõi (Idea.title): ${ctx.title}`,
  ]
  if (ctx.topicOverride) {
    lines.push(
      `- User chỉ định thêm (ưu tiên làm rõ trong kịch bản, không đổi sang chủ đề khác): ${ctx.topicOverride}`,
    )
  }
  if (ctx.contentAngle) lines.push(`- Góc khai thác (contentAngle): ${ctx.contentAngle}`)
  if (ctx.hookLine) lines.push(`- Gợi ý mở đầu từ Idea (có thể viết lại cho TTS): ${ctx.hookLine}`)
  if (ctx.targetAudience) lines.push(`- Đối tượng: ${ctx.targetAudience}`)
  if (ctx.pillar) lines.push(`- Pillar: ${ctx.pillar}`)
  lines.push(
    '- JSON title có thể hấp dẫn hơn Idea.title nhưng PHẢI cùng vấn đề cốt lõi; không series/phần 2; không nhảy sang chủ đề khác.',
  )
  return lines.join('\n')
}