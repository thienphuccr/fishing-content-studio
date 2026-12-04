import { Button } from '@/components/ui/Button'
import { FieldError, Input, Label, Textarea } from '@/components/ui/Field'
import { useToast } from '@/components/ui/Toast'
import { getPublishingSettings, updatePublishingSettings, type PublishingSettings } from '@/features/publishing/api'
import { formatPublishCopyBlock } from '@fcs/shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'

export function SettingsPublishingSection() {
  const toast = useToast()
  const client = useQueryClient()
  const { data, isLoading } = useQuery({ queryKey: ['publishing-settings'], queryFn: getPublishingSettings })
  const [draft, setDraft] = useState<PublishingSettings | null>(null)

  const save = useMutation({
    mutationFn: () => updatePublishingSettings(draft ?? {}),
    onSuccess: () => {
      toast.success('Đã lưu cài đặt kênh')
      void client.invalidateQueries({ queryKey: ['publishing-settings'] })
      void client.invalidateQueries({ queryKey: ['script-publishing'] })
    },
    onError: (e: unknown) => toast.error(e instanceof Error ? e.message : 'Không lưu được'),
  })

  if (isLoading) return <p className="text-sm text-muted">Đang tải…</p>
  const values = draft ?? data
  if (!values) return null

  const introCopy = formatPublishCopyBlock({
    title: values.brandName,
    caption: [
      values.tiktokChannelUrl ? `TikTok: ${values.tiktokChannelUrl}` : '',
      values.facebookPageUrl ? `Facebook: ${values.facebookPageUrl}` : '',
      values.youtubeChannelUrl ? `YouTube: ${values.youtubeChannelUrl}` : '',
      values.websiteUrl ? `Web: ${values.websiteUrl}` : '',
    ]
      .filter(Boolean)
      .join('\n'),
  })

  return (
    <section className="ui-surface max-w-2xl p-6">
      <h2 className="text-sm font-semibold text-ink">Hệ thống kênh Fish &amp; Tree</h2>
      <p className="mt-1 text-xs text-muted">Lưu link kênh thủ công — không kết nối API, không tự sửa Fanpage.</p>
      <div className="mt-4 space-y-3">
        <div>
          <Label htmlFor="brand">Tên thương hiệu</Label>
          <Input
            id="brand"
            value={values.brandName}
            onChange={(e) => setDraft({ ...values, brandName: e.target.value })}
          />
        </div>
        <PublishingUrlField
          label="Link kênh TikTok"
          id="tiktok"
          value={values.tiktokChannelUrl}
          onChange={(v) => setDraft({ ...values, tiktokChannelUrl: v })}
        />
        <PublishingUrlField
          label="Link Facebook Fanpage"
          id="fb"
          value={values.facebookPageUrl}
          onChange={(v) => setDraft({ ...values, facebookPageUrl: v })}
        />
        <PublishingUrlField
          label="Link kênh YouTube"
          id="yt"
          value={values.youtubeChannelUrl}
          onChange={(v) => setDraft({ ...values, youtubeChannelUrl: v })}
        />
        <PublishingUrlField
          label="Website"
          id="web"
          value={values.websiteUrl}
          onChange={(v) => setDraft({ ...values, websiteUrl: v })}
        />
        <PublishingPlatformToggle
          label="Bật TikTok"
          checked={values.platformTiktokEnabled}
          onChange={(c) => setDraft({ ...values, platformTiktokEnabled: c })}
        />
        <PublishingPlatformToggle
          label="Bật Facebook Reels"
          checked={values.platformFacebookEnabled}
          onChange={(c) => setDraft({ ...values, platformFacebookEnabled: c })}
        />
        <PublishingPlatformToggle
          label="Bật YouTube Shorts"
          checked={values.platformYoutubeEnabled}
          onChange={(c) => setDraft({ ...values, platformYoutubeEnabled: c })}
        />
        <Button type="button" disabled={save.isPending} onClick={() => void save.mutateAsync()}>
          Lưu cài đặt kênh
        </Button>
        <FieldError message={save.error instanceof Error ? save.error.message : undefined} />
        <div>
          <Label htmlFor="intro-copy">Giới thiệu kênh (sao chép cho Fanpage / ghim)</Label>
          <Textarea id="intro-copy" readOnly rows={6} value={introCopy} className="text-xs" />
          <Button
            type="button"
            className="mt-2"
            variant="outline"
            size="sm"
            onClick={() => void navigator.clipboard.writeText(introCopy).then(() => toast.success('Đã sao chép'))}
          >
            Sao chép giới thiệu
          </Button>
        </div>
      </div>
    </section>
  )
}

function PublishingUrlField({
  label,
  id,
  value,
  onChange,
}: {
  label: string
  id: string
  value: string
  onChange: (value: string) => void
}) {
  return (
    <div>
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} type="url" value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  )
}

function PublishingPlatformToggle({
  label,
  checked,
  onChange,
}: {
  label: string
  checked: boolean
  onChange: (checked: boolean) => void
}) {
  return (
    <label className="flex items-center gap-2 text-sm text-ink">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  )
}