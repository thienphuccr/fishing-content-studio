import { IdeaCategory } from '@prisma/client'
import { CONTENT_PILLARS } from '@fcs/shared'
import { describe, expect, it } from 'vitest'
import { buildIdeaContextFromRow, formatIdeaContextForPrompt } from '../src/modules/llm/llm-idea-script-context'
import { buildScriptDraftPrompt } from '../src/modules/llm/llm.prompt'

const pillarRows: Array<{ pillar: (typeof CONTENT_PILLARS)[number]; category: IdeaCategory; title: string }> = [
  { pillar: 'FISHING', category: IdeaCategory.FISHING_KNOWLEDGE, title: 'Chọn thẻ chì theo dòng chảy' },
  { pillar: 'FISH_FARMING', category: IdeaCategory.FISHING_KNOWLEDGE, title: 'Kiểm tra oxy ao sau mưa' },
  { pillar: 'FISH_DISCOVERY', category: IdeaCategory.FISH_SPECIES, title: 'Nhận diện cá trắm cỏ non' },
]

describe('Idea → Script alignment context (5.8.10)', () => {
  for (const row of pillarRows) {
    it(`maps ${row.pillar} idea fields into prompt block`, () => {
      const idea = {
        title: row.title,
        description: 'Gợi ý hook từ idea',
        contentAngle: 'So sánh trước/sau\nLý do hấp dẫn phụ',
        targetAudience: 'Người mới nuôi',
        category: row.category,
        notes: `contentPillar=${row.pillar}`,
      }
      const ctx = buildIdeaContextFromRow(idea, 'topic override nhỏ')
      expect(ctx.title).toBe(row.title)
      expect(ctx.contentAngle).toBe('So sánh trước/sau')
      expect(ctx.pillar).toBe(row.pillar)
      const block = formatIdeaContextForPrompt(ctx)
      expect(block).toContain(row.title)
      expect(block).toContain('So sánh trước/sau')
      expect(block).toContain('topic override nhỏ')
      expect(block).toContain('không series')

      const prompt = buildScriptDraftPrompt({
        topic: row.title,
        pillar: row.pillar,
        category: row.category,
        ideaContext: ctx,
        targetDurationSec: 30,
        maxScenes: 7,
        visualStyle: 'CINEMATIC_3D',
        targetSceneCount: 7,
      })
      expect(prompt).toContain('Bối cảnh Idea')
      expect(prompt).toMatch(/không #fyp|#fyp\/#viral/)
    })
  }

  it('topic override is distinct from idea title in context', () => {
    const ctx = buildIdeaContextFromRow(
      {
        title: 'Câu khuya cửa sông',
        description: null,
        contentAngle: null,
        targetAudience: null,
        category: IdeaCategory.FISHING_KNOWLEDGE,
        notes: 'contentPillar=FISHING',
      },
      'nhấn mạnh mồi sống',
    )
    expect(ctx.topicOverride).toBe('nhấn mạnh mồi sống')
    expect(formatIdeaContextForPrompt(ctx)).toMatch(/User chỉ định thêm/)
  })
})