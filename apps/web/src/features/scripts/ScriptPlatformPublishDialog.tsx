import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { DateTimePicker } from '@/components/ui/DateTimePicker'
import { FieldError, Input, Label, Select } from '@/components/ui/Field'
import { FormDialog } from '@/components/ui/FormDialog'
import { CalendarPlatformChip } from '@/features/calendar/CalendarPlatformChip'
import {
  getScriptPublishing,
  upsertScriptPlatformPost,
  type ScriptPlatformPost,
  type ScriptPublishingResponse,
} from '@/features/publishing/api'
import { cn } from '@/lib/cn'
import { fromDateTimeLocal, toDateTimeLocal } from '@/lib/format'
import { POST_PLATFORM_LABEL, POST_STATUS_LABEL } from '@/lib/labels'
import { formatPublishCopyBlock } from '@fcs/shared'
import { POST_STATUSES, type PostPlatform, type PostStatus, type ScriptPublishInfo, type ScriptStatus } from '@/types/api'
import { useToast } from '@/components/ui/Toast'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { markScriptPublished } from './api'

type TabDraft = {
  status: PostStatus
  scheduledLocal: string
  publishedLocal: string
  postUrl: string
  snapshot: string
  preserved: {
    title: string
    caption: string
    hashtags: string[]
    externalPostId: string | null
    notes: string
  }
}

function postToDraft(post: ScriptPlatformPost): TabDraft {
  const status = post.status ?? 'PLANNED'
  const scheduledLocal = toDateTimeLocal(post.scheduledAt)
  const publishedLocal = toDateTimeLocal(post.publishedAt)
  const postUrl = post.postUrl ?? ''
  const body = { status, scheduledLocal, publishedLocal, postUrl }
  return {
    ...body,
    snapshot: JSON.stringify(body),
    preserved: {
      title: post.title,
      caption: post.caption,
      hashtags: [...post.hashtags],
      externalPostId: post.externalPostId,
      notes: post.notes,
    },
  }
}

function isDraftDirty(draft: TabDraft) {
  const current = JSON.stringify({
    status: draft.status,
    scheduledLocal: draft.scheduledLocal,
    publishedLocal: draft.publishedLocal,
    postUrl: draft.postUrl,
  })
  return current !== draft.snapshot
}

function buildDrafts(data: ScriptPublishingResponse): Record<PostPlatform, TabDraft> {
  const map = {} as Record<PostPlatform, TabDraft>
  for (const row of data.platforms) {
    map[row.platform] = postToDraft(row.post)
  }
  return map
}

export type ScriptPlatformPublishDialogProps = {
  open: boolean
  scriptId: string
  scriptStatus: ScriptStatus
  publishInfo?: ScriptPublishInfo | null
  initialPlatform: PostPlatform
  onClose: () => void
}

export function ScriptPlatformPublishDialog({
  open,
  scriptId,
  scriptStatus,
  publishInfo,
  initialPlatform,
  onClose,
}: ScriptPlatformPublishDialogProps) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const { data, isLoading } = useQuery({
    queryKey: ['script-publishing', scriptId],
    queryFn: () => getScriptPublishing(scriptId),
    enabled: open,
  })
  const platforms = data?.platforms ?? []
  const [activePlatform, setActivePlatform] = useState<PostPlatform>(initialPlatform)
  const [drafts, setDrafts] = useState<Record<PostPlatform, TabDraft>>({} as Record<PostPlatform, TabDraft>)
  const [fieldError, setFieldError] = useState<string | null>(null)
  const [pendingTab, setPendingTab] = useState<PostPlatform | null>(null)
  const [tabSwitchConfirm, setTabSwitchConfirm] = useState(false)

  useEffect(() => {
    if (!open) return
    setActivePlatform(initialPlatform)
    setFieldError(null)
  }, [open, initialPlatform])

  useEffect(() => {
    if (!open || !data) return
    const next = buildDrafts(data)
    if (next.TIKTOK && initialPlatform === 'TIKTOK' && scriptStatus !== 'PUBLISHED' && !next.TIKTOK.publishedLocal) {
      const iso = publishInfo?.publishedAt ?? new Date().toISOString()
      const tiktokDraft: TabDraft = {
        ...next.TIKTOK,
        publishedLocal: toDateTimeLocal(iso),
        postUrl: publishInfo?.tiktokUrl ?? next.TIKTOK.postUrl ?? '',
        status: 'PUBLISHED',
      }
      tiktokDraft.snapshot = JSON.stringify({
        status: tiktokDraft.status,
        scheduledLocal: tiktokDraft.scheduledLocal,
        publishedLocal: tiktokDraft.publishedLocal,
        postUrl: tiktokDraft.postUrl,
      })
      next.TIKTOK = tiktokDraft
    }
    setDrafts(next)
  }, [open, data, initialPlatform, publishInfo?.publishedAt, publishInfo?.tiktokUrl, scriptStatus])

  const activeDraft = drafts[activePlatform]

  const setActiveDraft = useCallback(
    (patch: Partial<Pick<TabDraft, 'status' | 'scheduledLocal' | 'publishedLocal' | 'postUrl'>>) => {
      setDrafts((prev) => {
        const current = prev[activePlatform]
        if (!current) return prev
        return { ...prev, [activePlatform]: { ...current, ...patch } }
      })
    },
    [activePlatform],
  )

  const switchTab = (platform: PostPlatform) => {
    if (platform === activePlatform) return
    const current = drafts[activePlatform]
    if (current && isDraftDirty(current)) {
      setPendingTab(platform)
      setTabSwitchConfirm(true)
      return
    }
    setActivePlatform(platform)
    setFieldError(null)
  }

  const discardAndSwitch = () => {
    if (!data || !pendingTab) return
    const refreshed = buildDrafts(data)
    setDrafts(refreshed)
    setActivePlatform(pendingTab)
    setPendingTab(null)
    setTabSwitchConfirm(false)
    setFieldError(null)
  }

  const save = useMutation({
    mutationFn: async () => {
      const draft = drafts[activePlatform]
      if (!draft) return
      const trimmedUrl = draft.postUrl.trim()
      if (trimmedUrl && !/^https?:\/\//i.test(trimmedUrl)) {
        throw new Error('Link bài đăng phải bắt đầu bằng http:// hoặc https://')
      }
      const publishedAt = fromDateTimeLocal(draft.publishedLocal)
      const scheduledAt = fromDateTimeLocal(draft.scheduledLocal)

      if (
        activePlatform === 'TIKTOK' &&
        scriptStatus !== 'PUBLISHED' &&
        draft.status === 'PUBLISHED'
      ) {
        if (!publishedAt) throw new Error('Chọn ngày giờ đăng.')
        await markScriptPublished(scriptId, {
          confirm: true,
          publishedAt,
          tiktokUrl: trimmedUrl || undefined,
        })
        return
      }

      await upsertScriptPlatformPost(scriptId, activePlatform, {
        title: draft.preserved.title,
        caption: draft.preserved.caption,
        hashtags: draft.preserved.hashtags,
        externalPostId: draft.preserved.externalPostId,
        notes: draft.preserved.notes,
        status: draft.status,
        scheduledAt,
        publishedAt,
        postUrl: trimmedUrl,
      })
    },
    onSuccess: async () => {
      const draft = drafts[activePlatform]
      const marked =
        activePlatform === 'TIKTOK' && scriptStatus !== 'PUBLISHED' && draft?.status === 'PUBLISHED'
      setFieldError(null)
      toast.success(marked ? 'Đã đánh dấu đã đăng' : 'Đã lưu thông tin nền tảng')
      await queryClient.invalidateQueries({ queryKey: ['script-publishing', scriptId] })
      await queryClient.invalidateQueries({ queryKey: ['scripts'] })
      await queryClient.invalidateQueries({ queryKey: ['posts'] })
      await queryClient.invalidateQueries({ queryKey: ['scripts', scriptId] })
      onClose()
    },
    onError: (err: unknown) => {
      setFieldError(err instanceof Error ? err.message : 'Không lưu được')
    },
  })

  const sharedCopyHint = useMemo(() => {
    if (!data) return ''
    return formatPublishCopyBlock({
      title: data.scriptTitle,
      caption: data.scriptCaption,
      hashtags: data.scriptHashtags,
    }).slice(0, 120)
  }, [data])

  const submitLabel =
    activePlatform === 'TIKTOK' && scriptStatus !== 'PUBLISHED' && activeDraft?.status === 'PUBLISHED'
      ? 'Xác nhận đã đăng'
      : 'Lưu nền tảng này'

  return (
    <>
      <FormDialog
        open={open}
        title="Cập nhật thông tin xuất bản đa nền tảng"
        onClose={onClose}
        onSubmit={(event) => {
          event.preventDefault()
          void save.mutateAsync()
        }}
        submitting={save.isPending}
        submitLabel={submitLabel}
        wide
      >
        {isLoading || !data ? (
          <p className="text-sm text-muted">Đang tải…</p>
        ) : platforms.length === 0 ? (
          <p className="text-sm text-muted">Chưa bật nền tảng nào trong Cài đặt kênh.</p>
        ) : (
          <>
            <p className="text-xs text-muted">
              Tiêu đề, caption và hashtag dùng chung trên kịch bản (card Nội dung đăng chung ngay dưới Quản lý xuất bản). Mỗi tab
              lưu riêng trạng thái, lịch và link.
            </p>
            {sharedCopyHint ? (
              <p className="line-clamp-2 rounded-md bg-canvas px-3 py-2 text-xs text-muted" title={sharedCopyHint}>
                Nội dung chung: {data.scriptTitle}
              </p>
            ) : null}
            <div className="flex flex-wrap gap-1 border-b border-line pb-2">
              {platforms.map(({ platform }) => (
                <button
                  key={platform}
                  type="button"
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium',
                    activePlatform === platform ? 'bg-indigo-50 text-indigo-800 ring-1 ring-indigo-200' : 'text-muted hover:bg-canvas',
                  )}
                  onClick={() => switchTab(platform)}
                >
                  <CalendarPlatformChip platform={platform} />
                  {POST_PLATFORM_LABEL[platform]}
                  {drafts[platform] && isDraftDirty(drafts[platform]) ? (
                    <span className="size-1.5 rounded-full bg-amber-500" title="Chưa lưu" />
                  ) : null}
                </button>
              ))}
            </div>
            {activeDraft ? (
              <div className="space-y-3 pt-1">
                {activePlatform === 'TIKTOK' && scriptStatus !== 'PUBLISHED' ? (
                  <p className="text-xs text-amber-800">
                    Lần đầu đăng TikTok: chọn ngày giờ đăng và lưu để đánh dấu kịch bản đã đăng (không gọi API TikTok).
                  </p>
                ) : null}
                <div>
                  <Label htmlFor="plat-status">Trạng thái</Label>
                  <Select
                    id="plat-status"
                    value={activeDraft.status}
                    onChange={(e) => setActiveDraft({ status: e.target.value as PostStatus })}
                  >
                    {POST_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {POST_STATUS_LABEL[s]}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <Label>Lên lịch</Label>
                    <DateTimePicker
                      value={activeDraft.scheduledLocal}
                      onChange={(v) => setActiveDraft({ scheduledLocal: v })}
                    />
                  </div>
                  <div>
                    <Label>Đã đăng</Label>
                    <DateTimePicker
                      value={activeDraft.publishedLocal}
                      onChange={(v) => setActiveDraft({ publishedLocal: v })}
                    />
                  </div>
                </div>
                <div>
                  <Label htmlFor="plat-url">Link bài đăng</Label>
                  <Input
                    id="plat-url"
                    type="url"
                    placeholder="https://..."
                    value={activeDraft.postUrl}
                    onChange={(e) => setActiveDraft({ postUrl: e.target.value })}
                  />
                </div>
              </div>
            ) : null}
          </>
        )}
        <FieldError message={fieldError ?? undefined} />
      </FormDialog>

      <ConfirmDialog
        open={tabSwitchConfirm}
        title="Thay đổi chưa lưu"
        message="Tab hiện tại có thay đổi chưa lưu. Bỏ thay đổi và chuyển tab?"
        confirmLabel="Bỏ và chuyển"
        danger
        onClose={() => {
          setTabSwitchConfirm(false)
          setPendingTab(null)
        }}
        onConfirm={discardAndSwitch}
      />
    </>
  )
}