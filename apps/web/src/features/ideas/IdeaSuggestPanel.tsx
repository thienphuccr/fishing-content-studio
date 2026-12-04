import { Button } from '@/components/ui/Button'
import { Card, CardFooter } from '@/components/ui/Card'
import { Label, Select } from '@/components/ui/Field'
import { useToast } from '@/components/ui/Toast'
import { CONTENT_PILLAR_LABELS, isContentPillar, type ContentPillar } from '@/lib/content-pillars'
import { IdeaContentPillarSelect } from './IdeaContentPillarSelect'
import { Sparkles } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { LlmProviderBadge } from '@/features/llm/LlmProviderBadge'
import { createIdeaFromSuggestion, createIdeasFromSuggestions, suggestIdeas, type IdeaSuggestion } from './api'
export function IdeaSuggestPanel() {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [pillar, setPillar] = useState<ContentPillar | ''>('')
  const [count, setCount] = useState(3)
  const [loading, setLoading] = useState(false)
  const [savingAll, setSavingAll] = useState(false)
  const [suggestError, setSuggestError] = useState('')
  const [suggestions, setSuggestions] = useState<IdeaSuggestion[]>([])

  const load = async () => {
    if (loading) return
    setLoading(true)
    setSuggestError('')
    try {
      const result = await suggestIdeas({
        count,
        pillars: pillar ? [pillar] : undefined,
      })
      setSuggestions(result.suggestions)
      if (result.meta.shortfall > 0 && result.meta.message) {
        setSuggestError(result.meta.message)
      }
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : 'Không gợi ý được chủ đề'
      setSuggestError(message)
      toast.error(message)
    } finally {
      setLoading(false)
    }
  }

  const invalidateIdeas = () => {
    void queryClient.invalidateQueries({ queryKey: ['ideas'] })
    void queryClient.invalidateQueries({ queryKey: ['ideas', 'pillar-counts'] })
  }

  const save = async (row: IdeaSuggestion) => {
    try {
      await createIdeaFromSuggestion(row)
      invalidateIdeas()
      toast.success('Đã lưu ý tưởng')
      setSuggestions((prev) => prev.filter((s) => s.title !== row.title))
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : 'Không lưu được')
    }
  }

  const saveAll = async () => {
    if (savingAll || suggestions.length === 0) return
    setSavingAll(true)
    try {
      await createIdeasFromSuggestions(suggestions)
      invalidateIdeas()
      toast.success(`Đã lưu ${suggestions.length} ý tưởng (số tập FT liên tiếp)`)
      setSuggestions([])
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : 'Không lưu được hàng loạt')
    } finally {
      setSavingAll(false)
    }
  }

  return (
    <Card>
      <div className="border-b border-line px-4 pt-3">
        <LlmProviderBadge />
      </div>
      <div className="grid gap-3 p-4 md:grid-cols-4 md:items-end">
        <div>
          <Label htmlFor="suggest-pillar">Nhóm nội dung</Label>
          <IdeaContentPillarSelect
            id="suggest-pillar"
            emptyLabel="Tất cả nhóm"
            value={pillar}
            onChange={(next) => {
              setPillar(next as ContentPillar | '')
              if (suggestError) setSuggestError('')
            }}
          />
        </div>
        <div>
          <Label htmlFor="suggest-count">Số ý tưởng</Label>
          <Select
            id="suggest-count"
            value={String(count)}
            onChange={(e) => {
              setCount(Number(e.target.value))
              if (suggestError) setSuggestError('')
            }}
          >
            {[1, 2, 3, 5, 8].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </Select>
        </div>
        <Button
          variant="ai"
          className="md:col-span-2"
          icon={<Sparkles className="h-4 w-4" />}
          disabled={loading}
          onClick={() => void load()}
        >
          {loading ? 'Đang gợi ý...' : 'AI gợi ý chủ đề (nháp)'}
        </Button>
      </div>
      {loading ? (
        <p className="px-4 pb-2 text-sm text-muted">Đang chờ phản hồi… Có thể thử lại nếu quá lâu.</p>
      ) : null}
      {suggestError ? (
        <div
          className="mx-4 mb-2 rounded-[12px] border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900"
          role="alert"
        >
          {suggestError}
        </div>
      ) : null}
      {suggestions.length > 0 ? (
        <CardFooter>
          <div className="flex w-full flex-col items-stretch gap-3 border-t border-line p-4">
          <div className="flex justify-end">
            <Button size="sm" variant="soft" disabled={savingAll} onClick={() => void saveAll()}>
              {savingAll ? 'Đang lưu...' : 'Lưu tất cả'}
            </Button>
          </div>
          {suggestions.map((row) => (
            <div key={row.title} className="rounded-lg border border-line p-3 text-sm">
              <p className="font-semibold text-foreground">{row.title}</p>
              <p className="mt-1 text-muted">{row.hook}</p>
              <p className="mt-1 text-xs text-muted">
                {isContentPillar(row.pillar) ? CONTENT_PILLAR_LABELS[row.pillar] : row.pillar} · {row.targetAudience}
              </p>
              <p className="mt-1 text-xs">{row.appealReason}</p>
              <div className="mt-2 flex gap-2">
                <Button size="sm" onClick={() => void save(row)}>
                  Lưu ý tưởng
                </Button>
              </div>
            </div>
          ))}
          </div>
        </CardFooter>
      ) : null}
    </Card>
  )
}
