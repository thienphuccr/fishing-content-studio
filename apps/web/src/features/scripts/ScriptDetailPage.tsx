import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { EmptyState } from '@/components/ui/EmptyState'
import { ErrorState } from '@/components/ui/ErrorState'
import { FieldError, Input, Label, Textarea } from '@/components/ui/Field'
import { FormDialog } from '@/components/ui/FormDialog'
import { LoadingState } from '@/components/ui/LoadingState'
import { PageHeader } from '@/components/ui/PageHeader'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { useToast } from '@/components/ui/Toast'
import { formatClock, formatDate } from '@/lib/format'
import { SCRIPT_STATUS_LABEL } from '@/lib/labels'
import type { ScriptScene } from '@/types/api'
import { zodResolver } from '@hookform/resolvers/zod'
import { formatDurationFromMs } from '@/lib/format'
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Film,
  Copy,
  GripVertical,
  ImagePlus,
  Pencil,
  Plus,
  ExternalLink,
  RefreshCw,
  Image,
  Send,
  Trash2,
} from 'lucide-react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useParams } from 'react-router-dom'
import { SceneFootageDialog } from './SceneFootageDialog'
import { SceneGeneratedImagePreview } from './SceneGeneratedImagePreview'
import { SceneImageGallery } from './SceneImageGallery'
import { ScriptRenderPanel } from './ScriptRenderPanel'
import { ScriptVideoHistory } from './ScriptVideoHistory'
import { fetchImageGenerationConfig, preferredSceneImageProvider, type SceneImageProviderChoice } from './api'
import { useScript, useScriptMutations } from './hooks'
import { sceneFormSchema, type SceneFormValues } from './schema'
import { ScriptPublishDialog } from './ScriptPublishDialog'
import { ScriptTikTokCoverDialog } from './ScriptTikTokCoverDialog'
import { ScriptTikTokCoverPreview } from './ScriptTikTokCoverPreview'
import { formatTikTokPostCopy } from './tiktok-post'

export function ScriptDetailPage() {
  const { id } = useParams()
  const toast = useToast()
  const { data, isLoading, isError, error, refetch } = useScript(id)
  const mutations = useScriptMutations()
  const [editing, setEditing] = useState<ScriptScene | null | 'new'>(null)
  const [pendingDelete, setPendingDelete] = useState<ScriptScene | null>(null)
  const [footageScene, setFootageScene] = useState<ScriptScene | null>(null)
  const [imageBusyId, setImageBusyId] = useState<string | null>(null)
  const [renderJobId, setRenderJobId] = useState<string | null>(null)
  const [draggingId, setDraggingId] = useState<string | null>(null)
  const [publishOpen, setPublishOpen] = useState(false)
  const [coverOpen, setCoverOpen] = useState(false)
  const [imageProvider, setImageProvider] = useState<SceneImageProviderChoice>('cloudflare')
  const imageGenConfig = useQuery({
    queryKey: ['image-generation-config'],
    queryFn: fetchImageGenerationConfig,
    staleTime: 60_000,
  })

  useEffect(() => {
    const cfg = imageGenConfig.data
    if (!cfg) return
    setImageProvider(preferredSceneImageProvider(cfg))
  }, [imageGenConfig.data])
  const form = useForm<SceneFormValues>({
    resolver: zodResolver(sceneFormSchema),
    defaultValues: emptyScene(),
  })
  const queryClient = useQueryClient()
  const invalidateSceneGallery = (sceneId: string) => {
    if (!id) return
    void queryClient.invalidateQueries({ queryKey: ['scene-generated-images', id, sceneId] })
  }

  if (!id) return <ErrorState message="Thiếu mã kịch bản" />
  if (isLoading) return <LoadingState />
  if (isError || !data) {
    return <ErrorState message={error instanceof Error ? error.message : 'Không tìm thấy kịch bản'} onRetry={() => void refetch()} />
  }

  const scenes = [...(data.scenes ?? [])].sort((a, b) => a.sceneOrder - b.sceneOrder)

  const openCreate = () => {
    form.reset(emptyScene())
    setEditing('new')
  }

  const openEdit = (scene: ScriptScene) => {
    form.reset({
      duration: scene.duration,
      narration: scene.narration,
      visualDescription: scene.visualDescription,
      screenText: scene.screenText,
      transition: scene.transition,
    })
    setEditing(scene)
  }

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      if (editing === 'new') {
        await mutations.addScene.mutateAsync({ scriptId: id, payload: values })
        toast.success('Đã thêm cảnh')
      } else if (editing) {
        await mutations.patchScene.mutateAsync({ scriptId: id, sceneId: editing.id, payload: values })
        toast.success('Đã cập nhật cảnh')
      }
      setEditing(null)
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : 'Không lưu được cảnh')
    }
  })

  const move = async (index: number, direction: -1 | 1) => {
    const target = index + direction
    if (target < 0 || target >= scenes.length) return
    const next = [...scenes]
    const [current] = next.splice(index, 1)
    if (!current) return
    next.splice(target, 0, current)
    try {
      await mutations.reorder.mutateAsync({ scriptId: id, sceneIds: next.map((scene) => scene.id) })
      toast.success('Đã đổi thứ tự cảnh')
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : 'Không đổi thứ tự được')
    }
  }

  const generateImage = async (scene: ScriptScene) => {
    setImageBusyId(scene.id)
    try {
      await mutations.generateSceneImage.mutateAsync({ scriptId: id, sceneId: scene.id, provider: imageProvider })
      toast.success(scene.generatedImage ? 'Đã tạo lại ảnh' : 'Đã tạo ảnh')
      invalidateSceneGallery(scene.id)
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : 'Không tạo được ảnh')
    } finally {
      setImageBusyId(null)
    }
  }

  const uploadImage = async (scene: ScriptScene, file: File) => {
    setImageBusyId(scene.id)
    try {
      await mutations.uploadSceneImage.mutateAsync({ scriptId: id, sceneId: scene.id, file })
      toast.success('Đã thay ảnh từ file upload')
      invalidateSceneGallery(scene.id)
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : 'Không upload được ảnh')
    } finally {
      setImageBusyId(null)
    }
  }

  const pickStoredImage = async (scene: ScriptScene, assetId: string) => {
    if (!id || assetId === scene.generatedImageAssetId) return
    setImageBusyId(scene.id)
    try {
      await mutations.patchScene.mutateAsync({
        scriptId: id,
        sceneId: scene.id,
        payload: { generatedImageAssetId: assetId },
      })
      toast.success('Đã chọn ảnh để render')
      invalidateSceneGallery(scene.id)
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : 'Không chọn được ảnh')
    } finally {
      setImageBusyId(null)
    }
  }

  const onDrop = async (targetId: string) => {
    if (!draggingId || draggingId === targetId) return
    const ids = scenes.map((scene) => scene.id)
    const from = ids.indexOf(draggingId)
    const to = ids.indexOf(targetId)
    if (from < 0 || to < 0) return
    ids.splice(from, 1)
    ids.splice(to, 0, draggingId)
    setDraggingId(null)
    try {
      await mutations.reorder.mutateAsync({ scriptId: id, sceneIds: ids })
      toast.success('Đã đổi thứ tự cảnh')
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : 'Không đổi thứ tự được')
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title={data.title}
        description={`${data.hook || 'Chưa có hook'} · ${formatClock(data.estimatedDuration)} · Cập nhật ${formatDate(data.updatedAt)}`}
        actions={
          <div className="flex gap-2">
            <Link to="/scripts">
              <Button variant="outline" icon={<ArrowLeft className="h-4 w-4" />}>
                Danh sách
              </Button>
            </Link>
            <Button icon={<Plus className="h-4 w-4" />} onClick={openCreate}>
              Thêm cảnh
            </Button>
          </div>
        }
      />

      {data.productionMode === 'FROM_FOOTAGE' ? (
        <div className="rounded-[12px] border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          Chế độ từ tư liệu
          {data.sourceFootage?.originalName ? ` — clip: ${data.sourceFootage.originalName}` : ''}. Sắp hỗ trợ phân tích
          AI từ video; hiện chỉ lưu clip nguồn và gán cảnh (4B).
        </div>
      ) : null}

      {data.status === 'DRAFT' && data.productionMode === 'AI_GENERATED' ? (
        <div className="rounded-[12px] border border-line bg-canvas px-4 py-3 text-sm text-muted">
          Bản nháp — hãy kiểm tra lời thoại, hình ảnh và CTA trước khi dựng video. Nội dung AI chỉ là gợi ý.
        </div>
      ) : null}

      {data.status === 'APPROVED' || data.status === 'PUBLISHED' ? (
        <div className="rounded-[12px] border border-line bg-canvas px-4 py-3 text-sm">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="font-medium text-ink">Đăng TikTok thủ công</p>
              {data.status === 'PUBLISHED' && data.publishInfo?.publishedAt ? (
                <p className="mt-1 text-muted">
                  Đăng lúc {formatDate(data.publishInfo.publishedAt)}
                  {data.publishInfo.tiktokUrl ? (
                    <>
                      {' · '}
                      <a
                        href={data.publishInfo.tiktokUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-brand hover:underline"
                      >
                        Link TikTok
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </>
                  ) : null}
                </p>
              ) : (
                <p className="mt-1 text-muted">Sau khi đăng video lên TikTok, đánh dấu tại đây để theo dõi.</p>
              )}
            </div>
            <div className="flex w-full flex-wrap items-center justify-end gap-2 sm:w-auto">
              {data.tiktokCover ? (
                <button
                  type="button"
                  className="h-14 w-9 shrink-0 overflow-hidden rounded-md border border-line bg-white"
                  onClick={() => setCoverOpen(true)}
                  title="Xem ảnh bìa"
                >
                  <ScriptTikTokCoverPreview
                    scriptId={id}
                    hasCover
                    cacheKey={data.tiktokCover.updatedAt}
                    className="h-full w-full"
                  />
                </button>
              ) : null}
              <Button
                type="button"
                size="sm"
                variant="outline"
                icon={<Image className="h-4 w-4" />}
                onClick={() => setCoverOpen(true)}
              >
                Ảnh bìa
              </Button>
              <Button
                type="button"
                size="sm"
                variant={data.status === 'PUBLISHED' ? 'outline' : 'primary'}
                icon={<Send className="h-4 w-4" />}
                onClick={() => setPublishOpen(true)}
              >
                {data.status === 'PUBLISHED' ? 'Cập nhật thông tin đăng' : 'Đánh dấu đã đăng'}
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      <ScriptTikTokCoverDialog
        open={coverOpen}
        script={data}
        busy={mutations.uploadTikTokCover.isPending || mutations.deleteTikTokCover.isPending}
        onClose={() => setCoverOpen(false)}
        onUpload={async (file) => {
          try {
            await mutations.uploadTikTokCover.mutateAsync({ scriptId: id, file })
            toast.success('Đã lưu ảnh bìa TikTok.')
          } catch (caught) {
            toast.error(caught instanceof Error ? caught.message : 'Không tải ảnh lên được')
            throw caught
          }
        }}
        onDelete={async () => {
          try {
            await mutations.deleteTikTokCover.mutateAsync(id)
            toast.success('Đã xóa ảnh bìa.')
          } catch (caught) {
            toast.error(caught instanceof Error ? caught.message : 'Không xóa được ảnh bìa')
            throw caught
          }
        }}
      />

      <ScriptPublishDialog
        open={publishOpen}
        script={data}
        busy={mutations.markPublished.isPending}
        onClose={() => setPublishOpen(false)}
        onSubmit={async (payload) => {
          try {
            await mutations.markPublished.mutateAsync({ scriptId: id, payload })
            toast.success(data.status === 'PUBLISHED' ? 'Đã cập nhật thông tin đăng' : 'Đã đánh dấu đã đăng')
          } catch (caught) {
            toast.error(caught instanceof Error ? caught.message : 'Không lưu được thông tin đăng')
            throw caught
          }
        }}
      />

      <ScriptRenderPanel
        scriptId={id}
        scenes={scenes}
        activeJobId={renderJobId}
        onJobId={setRenderJobId}
        onError={(message) => toast.error(message)}
        onSuccess={(message) => toast.success(message)}
      />

      <ScriptVideoHistory scriptId={id} scriptTitle={data.title} />

      <div className="rounded-[12px] border border-line bg-canvas px-4 py-3 text-sm">
        <p className="font-medium text-ink">Nội dung đăng TikTok</p>
        <p className="mt-1 text-muted">Caption và hashtag từ kịch bản — dán thủ công lên TikTok.</p>
        <div className="mt-2 space-y-2">
          <div>
            <p className="text-xs font-medium tracking-wide text-muted uppercase">Caption</p>
            <p className="mt-1 whitespace-pre-wrap text-ink">
              {data.caption?.trim() ? data.caption : '(Chưa có caption — thêm trong chỉnh sửa kịch bản.)'}
            </p>
          </div>
          <div>
            <p className="text-xs font-medium tracking-wide text-muted uppercase">Hashtag</p>
            <p className="mt-1 text-ink">
              {data.hashtags?.length
                ? data.hashtags.join(' ')
                : '(Chưa có hashtag — thêm trong chỉnh sửa kịch bản.)'}
            </p>
          </div>
        </div>
        <Button
          type="button"
          className="mt-3"
          size="sm"
          variant="outline"
          icon={<Copy className="h-4 w-4" />}
          disabled={!formatTikTokPostCopy(data.caption ?? '', data.hashtags ?? [])}
          onClick={() => {
            const text = formatTikTokPostCopy(data.caption ?? '', data.hashtags ?? [])
            if (!text) {
              toast.error('Chưa có caption hoặc hashtag để sao chép.')
              return
            }
            void navigator.clipboard.writeText(text).then(
              () => toast.success('Đã sao chép caption và hashtag.'),
              () => toast.error('Không sao chép được — thử chọn thủ công.'),
            )
          }}
        >
          Sao chép caption + hashtag
        </Button>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <StatusBadge value={data.status} label={SCRIPT_STATUS_LABEL[data.status]} />
        <span className="text-sm text-muted">Danh sách cảnh ({scenes.length})</span>
        {data.productionMode === 'AI_GENERATED' ? (
          <label className="ml-auto flex items-center gap-2 text-sm text-muted">
            Tạo ảnh bằng
            <select
              className="rounded-md border border-line bg-canvas px-2 py-1 text-sm text-ink"
              value={imageProvider}
              onChange={(event) => setImageProvider(event.target.value as SceneImageProviderChoice)}
            >
              <option value="cloudflare" disabled={!imageGenConfig.data?.cloudflare.available}>
                Flux Schnell — Tiết kiệm
              </option>
              <option value="gemini" disabled={!imageGenConfig.data?.gemini.available}>
                Gemini — Chất lượng cao
                {imageGenConfig.data?.gemini.model ? ` (${imageGenConfig.data.gemini.model})` : ''}
              </option>
            </select>
          </label>
        ) : null}
        {data.hashtags.map((tag) => (
          <span key={tag} className="text-xs text-slate-500">
            {tag}
          </span>
        ))}
      </div>

      {scenes.length === 0 ? (
        <EmptyState
          title="Chưa có cảnh"
          description="Thêm cảnh rồi sắp xếp bằng nút lên/xuống hoặc kéo thả."
          action={
            <Button onClick={openCreate} icon={<Plus className="h-4 w-4" />}>
              Thêm cảnh
            </Button>
          }
        />
      ) : (
        <div className="w-full overflow-x-auto">
          <table className="w-full min-w-[920px] text-left text-sm">
            <thead>
              <tr className="border-b border-line">
                <th className="w-12 px-3 py-3 text-[11px] font-semibold tracking-wide text-muted uppercase">#</th>
                <th className="px-3 py-3 text-[11px] font-semibold tracking-wide text-muted uppercase">Tiêu đề cảnh</th>
                <th className="px-3 py-3 text-[11px] font-semibold tracking-wide text-muted uppercase">Thời lượng</th>
                <th className="px-3 py-3 text-[11px] font-semibold tracking-wide text-muted uppercase">Mô tả</th>
                <th className="px-3 py-3 text-[11px] font-semibold tracking-wide text-muted uppercase">Ảnh AI</th>
                <th className="px-3 py-3 text-[11px] font-semibold tracking-wide text-muted uppercase">Clip</th>
                <th className="px-3 py-3" />
              </tr>
            </thead>
            <tbody>
              {scenes.map((scene, index) => (
                <tr
                  key={scene.id}
                  draggable
                  onDragStart={() => setDraggingId(scene.id)}
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={() => void onDrop(scene.id)}
                  className="border-b border-line last:border-0"
                >
                  <td className="px-3 py-4 align-middle">
                    <div className="flex items-center gap-1 text-slate-400">
                      <GripVertical className="h-4 w-4 cursor-grab" />
                      <span className="text-sm font-medium text-ink">{index + 1}</span>
                    </div>
                  </td>
                  <td className="max-w-xs px-3 py-4 align-middle font-medium text-ink">
                    {scene.narration || 'Chưa có lời thoại'}
                  </td>
                  <td className="px-3 py-4 align-middle text-[#3F4254]">{formatClock(scene.duration)}</td>
                  <td className="max-w-sm px-3 py-4 align-middle text-[#3F4254]">
                    {scene.visualDescription || scene.screenText || '—'}
                  </td>
                  <td className="max-w-[160px] px-3 py-4 align-middle text-[#3F4254]">
                    {scene.generatedImage ? (
                      <div>
                        <p className="text-xs text-muted">
                          {scene.generatedImage.width}×{scene.generatedImage.height} · {scene.generatedImage.provider}
                        </p>
                        <SceneGeneratedImagePreview
                          imageId={scene.generatedImage.id}
                          alt={scene.visualDescription || `Cảnh ${index + 1}`}
                        />
                      </div>
                    ) : (
                      <span className="text-sm text-muted">Chưa có ảnh</span>
                    )}
                    <div className="mt-2 flex flex-wrap gap-1">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={imageBusyId === scene.id || mutations.generateSceneImage.isPending}
                        onClick={() => void generateImage(scene)}
                        icon={
                          scene.generatedImage ? (
                            <RefreshCw className="h-4 w-4" />
                          ) : (
                            <ImagePlus className="h-4 w-4" />
                          )
                        }
                      >
                        {imageBusyId === scene.id
                          ? 'Đang tạo...'
                          : scene.generatedImage
                            ? 'Tạo lại'
                            : 'Tạo ảnh'}
                      </Button>
                      <Button variant="ghost" size="sm" type="button" disabled={imageBusyId === scene.id}>
                        <label className="cursor-pointer">
                          Upload ảnh
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            className="sr-only"
                            disabled={imageBusyId === scene.id || mutations.uploadSceneImage.isPending}
                            onChange={(event) => {
                              const file = event.target.files?.[0]
                              if (file) void uploadImage(scene, file)
                              event.target.value = ''
                            }}
                          />
                        </label>
                      </Button>
                    </div>
                    {id ? (
                      <SceneImageGallery
                        scriptId={id}
                        sceneId={scene.id}
                        sceneOrder={scene.sceneOrder}
                        selectedImageId={scene.generatedImageAssetId}
                        disabled={imageBusyId === scene.id || mutations.patchScene.isPending}
                        onSelect={(assetId) => pickStoredImage(scene, assetId)}
                        onMutated={() => {
                          invalidateSceneGallery(scene.id)
                          void refetch()
                        }}
                      />
                    ) : null}
                  </td>
                  <td className="max-w-xs px-3 py-4 align-middle text-[#3F4254]">
                    {scene.footage ? (
                      <button
                        type="button"
                        className="text-left text-sm text-ink hover:underline"
                        onClick={() => setFootageScene(scene)}
                      >
                        <span className="font-medium">{scene.footage.originalName}</span>
                        <span className="mt-0.5 block text-xs text-muted">
                          {formatDurationFromMs(scene.footage.durationMs)}
                        </span>
                      </button>
                    ) : (
                      <span className="text-sm text-muted">Chưa chọn clip</span>
                    )}
                  </td>
                  <td className="px-3 py-4 align-middle">
                    <div className="flex flex-wrap justify-end gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setFootageScene(scene)}
                        icon={<Film className="h-4 w-4" />}
                      >
                        Clip
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => void move(index, -1)} icon={<ArrowUp className="h-4 w-4" />}>
                        Lên
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => void move(index, 1)} icon={<ArrowDown className="h-4 w-4" />}>
                        Xuống
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => openEdit(scene)} icon={<Pencil className="h-4 w-4" />}>
                        Sửa
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => setPendingDelete(scene)} icon={<Trash2 className="h-4 w-4" />}>
                        Xóa
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <FormDialog
        open={editing !== null}
        title={editing === 'new' ? 'Thêm cảnh' : 'Sửa cảnh'}
        onClose={() => setEditing(null)}
        onSubmit={onSubmit}
        submitting={mutations.addScene.isPending || mutations.patchScene.isPending}
      >
        <div>
          <Label htmlFor="scene-duration">Thời lượng (giây)</Label>
          <Input id="scene-duration" type="number" min={0} max={600} {...form.register('duration', { valueAsNumber: true })} />
          <FieldError message={form.formState.errors.duration?.message} />
        </div>
        <div>
          <Label htmlFor="scene-narration">Lời thoại</Label>
          <Textarea id="scene-narration" {...form.register('narration')} />
        </div>
        <div>
          <Label htmlFor="scene-visual">Hình ảnh</Label>
          <Textarea id="scene-visual" {...form.register('visualDescription')} />
        </div>
        <div>
          <Label htmlFor="scene-text">Chữ trên màn hình</Label>
          <Input id="scene-text" {...form.register('screenText')} />
        </div>
        <div>
          <Label htmlFor="scene-transition">Hiệu ứng chuyển</Label>
          <Input id="scene-transition" {...form.register('transition')} />
        </div>
      </FormDialog>

      {footageScene ? (
        <SceneFootageDialog
          key={footageScene.id}
          open
          scene={footageScene}
          busy={mutations.patchScene.isPending}
          onClose={() => setFootageScene(null)}
          onAssign={async (footageId) => {
            try {
              await mutations.patchScene.mutateAsync({
                scriptId: id,
                sceneId: footageScene.id,
                payload: { footageAssetId: footageId },
              })
              toast.success('Đã gán clip')
              setFootageScene(null)
            } catch (caught) {
              toast.error(caught instanceof Error ? caught.message : 'Không gán được clip')
            }
          }}
          onClear={async () => {
            try {
              await mutations.patchScene.mutateAsync({
                scriptId: id,
                sceneId: footageScene.id,
                payload: { footageAssetId: null },
              })
              toast.success('Đã bỏ gán clip')
              setFootageScene(null)
            } catch (caught) {
              toast.error(caught instanceof Error ? caught.message : 'Không bỏ gán được')
            }
          }}
        />
      ) : null}

      <ConfirmDialog
        open={pendingDelete !== null}
        title="Xóa cảnh"
        message="Xóa cảnh này khỏi kịch bản?"
        confirmLabel="Xóa"
        danger
        onClose={() => setPendingDelete(null)}
        onConfirm={() => {
          if (!pendingDelete) return
          void mutations.removeScene
            .mutateAsync({ scriptId: id, sceneId: pendingDelete.id })
            .then(() => toast.success('Đã xóa cảnh'))
            .catch((caught: unknown) => toast.error(caught instanceof Error ? caught.message : 'Không xóa được'))
        }}
      />
    </div>
  )
}

function emptyScene(): SceneFormValues {
  return {
    duration: 5,
    narration: '',
    visualDescription: '',
    screenText: '',
    transition: '',
  }
}
