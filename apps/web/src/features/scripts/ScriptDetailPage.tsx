import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { EmptyState } from '@/components/ui/EmptyState'
import { ErrorState } from '@/components/ui/ErrorState'
import { FieldError, Input, Label, Textarea } from '@/components/ui/Field'
import { FormDialog } from '@/components/ui/FormDialog'
import { LoadingState } from '@/components/ui/LoadingState'
import { Card, CardBody } from '@/components/ui/Card'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { useToast } from '@/components/ui/Toast'
import { formatClock } from '@/lib/format'
import { queryKeys } from '@/lib/query-keys'
import { SCRIPT_STATUS_LABEL } from '@/lib/labels'
import type { PostPlatform, ScriptScene } from '@/types/api'
import { zodResolver } from '@hookform/resolvers/zod'
import { formatDurationFromMs } from '@/lib/format'
import {
  ArrowDown,
  ArrowUp,
  CalendarClock,
  Clock,
  Copy,
  GripVertical,
  ImagePlus,
  Pencil,
  Plus,
  ExternalLink,
  RefreshCw,
  Image,
  Send,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useRegisterAppHeaderBack } from '@/components/layout/app-header-back'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { useLocation, useParams } from 'react-router-dom'
import type { ScriptStatus } from '@/types/api'
import { SceneFootageDialog } from './SceneFootageDialog'
import { SceneSceneThumb } from './SceneSceneThumb'
import { SceneImageGallery } from './SceneImageGallery'
import { SceneSceneMediaControls } from './SceneSceneMediaControls'
import type { SceneRenderMediaKind } from '@/types/api'
import { ScriptRenderPanel } from './ScriptRenderPanel'
import {
  PublishingStatusBadge,
  ScriptPublishingSection,
  type ScriptPublishingSectionRef,
} from './ScriptPublishingSection'
import { getScriptPublishing } from '@/features/publishing/api'
import { CalendarPlatformChip } from '@/features/calendar/CalendarPlatformChip'
import { isValidHttpUrl, publishingStatusLabel } from '@fcs/shared'
import { ScriptVideoHistory } from './ScriptVideoHistory'
import {
  fetchImageGenerationConfig,
  preferredSceneImageProvider,
  type SceneImageProviderChoice,
  type SceneImageWorkflowChoice,
} from './api'
import {
  ADOBE_FIREFLY_MODEL_OPTIONS,
  ADOBE_FIREFLY_URL,
  buildAdobeFireflyCoverPrompt,
  buildAdobeFireflyScenePrompt,
  readAdobeFireflyModelPref,
  saveAdobeFireflyModelPref,
  type AdobeFireflyModelId,
} from './adobe-firefly-prompt'
import { useScript, useScriptMutations } from './hooks'
import { sceneFormSchema, type SceneFormValues } from './schema'
import { ScriptTikTokCoverDialog } from './ScriptTikTokCoverDialog'
import { ScriptTikTokCoverPreview } from './ScriptTikTokCoverPreview'
import { assessOfficialProductionExport } from '@fcs/shared'
import { copyTextToClipboard, formatScriptForChatGptCopy } from './chatgpt-script-copy'
import { parseEpisodeNumberFromTitle } from '@fcs/shared'
import { EnvironmentPlanCard } from './EnvironmentPlanCard'
import { ProductionQACard } from './ProductionQACard'
import { ScriptImageQACard } from './ScriptImageQACard'
import {
  useAutoImageQa,
  useAutoProductionLock,
  useProductionPreflightSync,
} from './useProductionQaAutomation'
import { getProductionPack, ensureProductionLock as ensureLockApi } from './api'
import { formatTikTokPostCopy } from './tiktok-post'
import { formatPublishCopyBlock } from '@fcs/shared'
import { SCRIPT_PUBLISH_TIME_TOOLTIP, ScriptTimestampLine } from './script-timestamps'
import { buttonFocusDanger, buttonFocusSlate } from '@/components/ui/button-tokens'
import { cn } from '@/lib/cn'

const sceneActionBtn =
  'h-[30px] min-h-[30px] gap-1.5 rounded-[7px] px-2 text-[13px] font-medium leading-none disabled:cursor-not-allowed disabled:opacity-45'
const sceneReorderBtn =
  'inline-flex h-[30px] w-[30px] min-h-[30px] min-w-[30px] shrink-0 items-center justify-center gap-0 rounded-[7px] border border-slate-200 bg-slate-100 p-0 text-slate-600 transition-colors hover:border-slate-300 hover:bg-slate-200 hover:text-slate-800 disabled:cursor-not-allowed disabled:opacity-40'
const sceneIconSm = 'h-3.5 w-3.5 shrink-0'
const sceneReorderIcon = 'h-4 w-4 shrink-0'

const COVER_MANAGE_STATUSES: ScriptStatus[] = ['DRAFT', 'REVIEW', 'APPROVED', 'PUBLISHED']
const PUBLISH_STATUSES: ScriptStatus[] = ['APPROVED', 'PUBLISHED']
const MARK_PUBLISH_NEED_READY_VIDEO =
  'Cần có video render thành công trước khi đánh dấu đã đăng.'

export function ScriptDetailPage() {
  const { id } = useParams()
  const location = useLocation()
  const toast = useToast()
  const { data, isLoading, isFetching, isError, error, refetch } = useScript(id)
  const mutations = useScriptMutations()
  const [editing, setEditing] = useState<ScriptScene | null | 'new'>(null)
  const [pendingDelete, setPendingDelete] = useState<ScriptScene | null>(null)
  const [footageScene, setFootageScene] = useState<ScriptScene | null>(null)
  const [imageBusyId, setImageBusyId] = useState<string | null>(null)
  const [renderJobId, setRenderJobId] = useState<string | null>(null)
  const [draggingId, setDraggingId] = useState<string | null>(null)
  const publishingRef = useRef<ScriptPublishingSectionRef>(null)
  const [coverOpen, setCoverOpen] = useState(false)
  const [copyChatGptBusy, setCopyChatGptBusy] = useState(false)
  const [approveBusy, setApproveBusy] = useState(false)
  const [tiktokCaptionDraft, setTiktokCaptionDraft] = useState('')
  const [tiktokHashtagsDraft, setTiktokHashtagsDraft] = useState('')
  const [tiktokFieldsTouched, setTiktokFieldsTouched] = useState(false)
  const [tiktokRegenConfirm, setTiktokRegenConfirm] = useState(false)
  const [imageWorkflow, setImageWorkflow] = useState<SceneImageWorkflowChoice>('cloudflare')
  const [adobeModel, setAdobeModel] = useState<AdobeFireflyModelId>(() => readAdobeFireflyModelPref())
  const [copyAdobeCoverBusy, setCopyAdobeCoverBusy] = useState(false)
  const imageWorkflowInit = useRef(false)
  const imageGenConfig = useQuery({
    queryKey: ['image-generation-config'],
    queryFn: fetchImageGenerationConfig,
    staleTime: 60_000,
  })

  useProductionPreflightSync(id, data)
  useAutoProductionLock(id, data)
  const autoImageQa = useAutoImageQa(id, data)

  const scriptPublishingEnabled =
    Boolean(id) && Boolean(data) && COVER_MANAGE_STATUSES.includes(data!.status)
  const { data: scriptPublishing } = useQuery({
    queryKey: ['script-publishing', id],
    queryFn: () => getScriptPublishing(id!),
    enabled: scriptPublishingEnabled,
  })

  useEffect(() => {
    const cfg = imageGenConfig.data
    if (!cfg || imageWorkflowInit.current) return
    imageWorkflowInit.current = true
    setImageWorkflow(preferredSceneImageProvider(cfg))
  }, [imageGenConfig.data])

  const imageProvider: SceneImageProviderChoice =
    imageWorkflow === 'adobe' ? 'cloudflare' : imageWorkflow
  const adobeManual = imageWorkflow === 'adobe'

  useEffect(() => {
    if (!data || tiktokFieldsTouched) return
    setTiktokCaptionDraft(data.caption?.trim() ?? '')
    setTiktokHashtagsDraft((data.hashtags ?? []).join(' '))
  }, [data, tiktokFieldsTouched])
  const form = useForm<SceneFormValues>({
    resolver: zodResolver(sceneFormSchema),
    defaultValues: emptyScene(),
  })
  const queryClient = useQueryClient()
  const invalidateSceneGallery = (sceneId: string) => {
    if (!id) return
    void queryClient.invalidateQueries({ queryKey: ['scene-generated-images', id, sceneId] })
  }

  const scriptsListReturn = useMemo(() => {
    const state = location.state
    if (
      state &&
      typeof state === 'object' &&
      'scriptsListReturn' in state &&
      typeof (state as { scriptsListReturn?: string }).scriptsListReturn === 'string'
    ) {
      return (state as { scriptsListReturn: string }).scriptsListReturn
    }
    return '/scripts'
  }, [location.state])

  const headerBackRegistration = useMemo(
    () =>
      id
        ? {
            to: scriptsListReturn,
            label: 'Quay lại',
            ariaLabel: 'Quay lại danh sách kịch bản',
          }
        : null,
    [id, scriptsListReturn],
  )
  useRegisterAppHeaderBack(headerBackRegistration)

  if (!id) return <ErrorState message="Thiếu mã kịch bản" />
  if (isLoading) return <LoadingState />
  if (isError || !data) {
    return <ErrorState message={error instanceof Error ? error.message : 'Không tìm thấy kịch bản'} onRetry={() => void refetch()} />
  }

  const scenes = [...(data.scenes ?? [])].sort((a, b) => a.sceneOrder - b.sceneOrder)
  const canManageCover = COVER_MANAGE_STATUSES.includes(data.status)
  const canPublish = PUBLISH_STATUSES.includes(data.status)
  const publishMarkEnabled =
    data.status === 'PUBLISHED' || (data.status === 'APPROVED' && data.readyVideoForPublish === true)
  const publishMarkChecking = data.status === 'APPROVED' && isFetching
  const publishMarkDisabled = canPublish && !publishMarkEnabled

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

  const copyAdobeScenePrompt = async (scene: ScriptScene) => {
    const built = buildAdobeFireflyScenePrompt({
      introduction: data.introduction ?? '',
      title: data.title,
      sceneOrder: scene.sceneOrder,
      model: adobeModel,
    })
    if (!built.ok) {
      toast.error(built.message)
      return
    }
    try {
      await copyTextToClipboard(built.text)
      toast.success(`Đã copy prompt Adobe — cảnh ${scene.sceneOrder}`)
    } catch {
      toast.error('Không copy được — thử chọn thủ công.')
    }
  }

  const copyAdobeCoverPrompt = async () => {
    if (copyAdobeCoverBusy) return
    setCopyAdobeCoverBusy(true)
    try {
      const built = buildAdobeFireflyCoverPrompt({
        introduction: data.introduction ?? '',
        title: data.title,
        model: adobeModel,
      })
      if (!built.ok) {
        toast.error(built.message)
        return
      }
      await copyTextToClipboard(built.text)
      toast.success('Đã copy prompt Adobe — cover')
    } catch {
      toast.error('Không copy được — thử chọn thủ công.')
    } finally {
      setCopyAdobeCoverBusy(false)
    }
  }

  const generateImage = async (scene: ScriptScene) => {
    if (adobeManual) {
      await copyAdobeScenePrompt(scene)
      return
    }
    setImageBusyId(scene.id)
    try {
      await mutations.generateSceneImage.mutateAsync({ scriptId: id, sceneId: scene.id, provider: imageProvider })
      toast.success(scene.generatedImage ? 'Đã tạo lại ảnh' : 'Đã tạo ảnh')
      invalidateSceneGallery(scene.id)
      autoImageQa.scheduleSceneQa(scene.id)
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : 'Không tạo được ảnh')
    } finally {
      setImageBusyId(null)
    }
  }

  const setKeepFootageAudio = async (scene: ScriptScene, enabled: boolean) => {
    if (Boolean(scene.keepFootageAudio) === enabled) return
    if (enabled && scene.footage?.audioMetaProbed && !scene.footage.hasAudioStream) {
      toast.error('Video nguồn không có âm thanh.')
      return
    }
    try {
      await mutations.patchScene.mutateAsync({
        scriptId: id!,
        sceneId: scene.id,
        payload: {
          keepFootageAudio: enabled,
          ...(enabled && (scene.footageAudioVolumePercent ?? 20) <= 0
            ? { footageAudioVolumePercent: 20 }
            : {}),
        },
      })
      toast.success(enabled ? 'Sẽ trộn âm thanh gốc MP4 khi render' : 'Chỉ dùng giọng đọc + nhạc nền chung')
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : 'Không lưu được tùy chọn âm thanh')
    }
  }

  const setFootageAudioVolume = async (scene: ScriptScene, percent: number) => {
    const next = Math.min(100, Math.max(0, Math.round(percent)))
    if ((scene.footageAudioVolumePercent ?? 20) === next) return
    try {
      await mutations.patchScene.mutateAsync({
        scriptId: id,
        sceneId: scene.id,
        payload: { footageAudioVolumePercent: next },
      })
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : 'Không lưu được âm lượng clip')
    }
  }

  const setSceneMediaKind = async (scene: ScriptScene, kind: SceneRenderMediaKind) => {
    if ((scene.renderMediaKind ?? 'IMAGE') === kind) return
    try {
      await mutations.patchScene.mutateAsync({
        scriptId: id,
        sceneId: scene.id,
        payload: { renderMediaKind: kind },
      })
      toast.success(kind === 'VIDEO' ? 'Cảnh dùng video MP4 khi render' : 'Cảnh dùng ảnh khi render')
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : 'Không đổi loại tài nguyên được')
    }
  }

  const uploadSceneFootage = async (scene: ScriptScene, file: File) => {
    setImageBusyId(scene.id)
    try {
      await mutations.uploadSceneFootage.mutateAsync({ scriptId: id, sceneId: scene.id, file })
      toast.success('Đã gán video MP4 cho cảnh')
      void refetch()
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : 'Không upload được video')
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
      if ((scene.renderMediaKind ?? 'IMAGE') !== 'VIDEO') autoImageQa.scheduleSceneQa(scene.id)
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
      autoImageQa.scheduleSceneQa(scene.id)
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : 'Không chọn được ảnh')
    } finally {
      setImageBusyId(null)
    }
  }

  const copyForChatGpt = async () => {
    if (copyChatGptBusy) return
    setCopyChatGptBusy(true)
    try {
      let script = data
      if (!script.scenes?.length) {
        const refreshed = await refetch()
        if (!refreshed.data) {
          toast.error('Không tải được kịch bản — thử lại.')
          return
        }
        script = refreshed.data
      }
      if (!script?.scenes?.length) {
        toast.error('Kịch bản chưa có cảnh — không thể copy.')
        return
      }
      if (script.status === 'APPROVED') {
        await ensureLockApi(script.id)
        void queryClient.invalidateQueries({ queryKey: queryKeys.script(script.id) })
      }
      try {
        const pack = await getProductionPack(script.id)
        await copyTextToClipboard(pack.packText)
        toast.success(`Đã copy Production Pack v${pack.lockVersion} cho ChatGPT`)
        return
      } catch {
        // fall back bản nháp
      }
      const assessment = assessOfficialProductionExport({
        id: script.id,
        title: script.title,
        introduction: script.introduction ?? '',
        scenes: script.scenes.map((s) => ({
          sceneOrder: s.sceneOrder,
          narration: s.narration,
          screenText: s.screenText,
          visualDescription: s.visualDescription,
          imagePromptEn: s.imagePromptEn,
          duration: s.duration,
          generatedImageAssetId: s.generatedImageAssetId,
        })),
        hook: script.hook,
        caption: script.caption,
        hashtags: script.hashtags,
      })
      if (assessment.code === 'DRIFT') {
        toast.error(assessment.message ?? 'Nội dung lệch bản khóa — sửa hoặc khóa lại.')
        return
      }
      if (assessment.code === 'BLOCKER') {
        toast.error(assessment.message ?? 'Còn BLOCKER — sửa trước khi copy pack chính thức.')
        return
      }
      const text = formatScriptForChatGptCopy(
        {
          title: script.title,
          hook: script.hook,
          caption: script.caption,
          hashtags: script.hashtags,
          introduction: script.introduction,
          scenes: script.scenes,
          episodeNumber: parseEpisodeNumberFromTitle(script.title),
        },
        'draft',
      )
      await copyTextToClipboard(text)
      toast.success('Đã copy bản nháp cho ChatGPT — cần duyệt + khóa trước pack chính thức.')
    } catch (caught) {
      toast.error(
        caught instanceof Error ? caught.message : 'Không copy được — thử lại hoặc cho phép quyền clipboard.',
      )
    } finally {
      setCopyChatGptBusy(false)
    }
  }

  const approveScript = async () => {
    if (!id || !data || approveBusy || mutations.update.isPending) return
    if (data.status === 'APPROVED' || data.status === 'PUBLISHED' || data.status === 'ARCHIVED') return
    setApproveBusy(true)
    try {
      await mutations.update.mutateAsync({ id, payload: { status: 'APPROVED' } })
      const lock = await ensureLockApi(id)
      void queryClient.invalidateQueries({ queryKey: queryKeys.script(id) })
      void queryClient.invalidateQueries({ queryKey: ['production-preflight', id] })
      if (lock.action === 'blocked') {
        toast.error(
          lock.message ??
            `Đã duyệt nhưng chưa khóa được — còn ${lock.blockers ?? 0} BLOCKER. Xem QA sản xuất và sửa.`,
        )
        return
      }
      if (lock.action === 'locked') {
        toast.success(`Đã duyệt và khóa Production Pack v${lock.lockVersion ?? ''}.`.trim())
        return
      }
      if (lock.action === 'already_locked') {
        toast.success(`Đã duyệt kịch bản (pack v${lock.lockVersion ?? '?'}). Copy cho ChatGPT dùng bản chính thức.`)
        return
      }
      if (lock.action === 'skipped' && lock.reason === 'drift') {
        toast.error(lock.message ?? 'Đã duyệt — nội dung lệch khóa, cần khóa lại trong QA sản xuất.')
        return
      }
      toast.success('Đã duyệt kịch bản.')
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : 'Không duyệt được kịch bản.')
    } finally {
      setApproveBusy(false)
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

  const platformPostUrl = (platform: PostPlatform, postUrl: string) => {
    if (isValidHttpUrl(postUrl)) return postUrl
    if (platform === 'TIKTOK' && isValidHttpUrl(data.publishInfo?.tiktokUrl)) {
      return data.publishInfo!.tiktokUrl!
    }
    return null
  }

  const sidebarCoverBlock = canManageCover ? (
    <div className="ui-surface p-3 text-sm sm:p-4">
      <p className="font-medium text-ink">{canPublish ? 'Đăng video thủ công' : 'Ảnh bìa'}</p>
      <div className="mt-2 flex gap-2.5">
        {data.tiktokCover ? (
          <button
            type="button"
            className="flex h-[96px] w-[54px] shrink-0 items-center justify-center overflow-hidden rounded-md border border-line bg-canvas"
            onClick={() => setCoverOpen(true)}
            title="Xem ảnh bìa 9:16"
          >
            <ScriptTikTokCoverPreview
              scriptId={id}
              hasCover
              cacheKey={data.tiktokCover.updatedAt}
              className="object-contain"
            />
          </button>
        ) : (
          <div
            className="flex h-[96px] w-[54px] shrink-0 items-center justify-center rounded-md border border-dashed border-line bg-canvas px-1 text-center text-[10px] leading-tight text-muted"
            aria-hidden
          >
            Chưa có bìa
          </div>
        )}
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          {canPublish ? (
            <>
              {(scriptPublishing?.platforms.length ?? 0) > 0 ? (
                <ul className="space-y-1">
                  {scriptPublishing!.platforms.map(({ platform, post }) => {
                    const link = platformPostUrl(platform, post.postUrl)
                    return (
                      <li key={platform} className="flex min-w-0 flex-wrap items-center gap-1.5">
                        <CalendarPlatformChip platform={platform} />
                        <PublishingStatusBadge post={post} label={publishingStatusLabel(post)} />
                        {link ? (
                          <a
                            href={link}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex shrink-0 items-center gap-0.5 text-[11px] text-indigo-700 hover:text-indigo-800 hover:underline"
                          >
                            Link bài
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        ) : null}
                      </li>
                    )
                  })}
                </ul>
              ) : null}
              {publishMarkDisabled ? (
                <p className="text-[11px] leading-snug text-muted" title={MARK_PUBLISH_NEED_READY_VIDEO}>
                  {MARK_PUBLISH_NEED_READY_VIDEO}
                </p>
              ) : null}
            </>
          ) : (
            <p className="text-[11px] leading-snug text-muted">
              Có thể thêm ảnh bìa 9:16 trước khi duyệt. Upload không đổi trạng thái kịch bản.
            </p>
          )}
          <div className="mt-auto flex flex-wrap gap-1.5 pt-0.5">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-9"
              icon={<Image className="h-4 w-4" />}
              onClick={() => setCoverOpen(true)}
            >
              Ảnh bìa
            </Button>
            {canPublish ? (
              <Button
                type="button"
                size="sm"
                variant={data.status === 'PUBLISHED' ? 'outline' : 'primary'}
                className="h-9"
                icon={<Send className="h-4 w-4" />}
                disabled={publishMarkDisabled || publishMarkChecking}
                title={publishMarkDisabled ? MARK_PUBLISH_NEED_READY_VIDEO : undefined}
                aria-disabled={publishMarkDisabled || publishMarkChecking}
                onClick={() => {
                  if (publishMarkDisabled || publishMarkChecking) return
                  publishingRef.current?.openPlatformModal('TIKTOK')
                }}
              >
                {publishMarkChecking
                  ? 'Đang kiểm tra…'
                  : data.status === 'PUBLISHED'
                    ? 'Cập nhật đăng'
                    : 'Đánh dấu đã đăng'}
              </Button>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  ) : (
    <div className="ui-surface hidden p-3 text-xs text-muted lg:block sm:p-4">
      Kịch bản đã lưu trữ — không chỉnh ảnh bìa hoặc đánh dấu đăng.
    </div>
  )

  return (
    <div className="space-y-3">
      <div className="ui-surface p-3 sm:p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 flex-1">
            <h1 className="min-w-0 truncate text-lg font-semibold leading-snug text-ink sm:text-xl">{data.title}</h1>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs sm:text-sm">
              <StatusBadge value={data.status} label={SCRIPT_STATUS_LABEL[data.status]} />
              <span className="text-muted">
                {scenes.length} cảnh · {formatClock(data.estimatedDuration)}
              </span>
              <span className="hidden h-3 w-px bg-line sm:inline" aria-hidden />
              <span className="flex items-center gap-1 text-muted">
                <CalendarClock className="h-3 w-3 shrink-0 text-slate-400" aria-hidden />
                <ScriptTimestampLine label="Tạo" iso={data.createdAt} />
              </span>
              <span className="flex items-center gap-1 text-muted">
                <Clock className="h-3 w-3 shrink-0 text-slate-400" aria-hidden />
                <ScriptTimestampLine
                  label="Cập nhật"
                  iso={data.updatedAt}
                  title="Lần sửa kịch bản gần nhất — không dùng làm giờ đăng TikTok"
                />
              </span>
              {data.status === 'PUBLISHED' ? (
                <span className="flex items-center gap-1 text-muted">
                  <Send className="h-3 w-3 shrink-0 text-slate-400" aria-hidden />
                  {data.publishInfo?.publishedAt ? (
                    <ScriptTimestampLine
                      label="Đã đăng"
                      iso={data.publishInfo.publishedAt}
                      title={SCRIPT_PUBLISH_TIME_TOOLTIP}
                    />
                  ) : (
                    <span>Đã xác nhận đăng (chưa có giờ)</span>
                  )}
                </span>
              ) : null}
            </div>
            {data.hook ? <p className="mt-1 line-clamp-1 text-sm text-muted">{data.hook}</p> : null}
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            {data.status !== 'APPROVED' && data.status !== 'PUBLISHED' && data.status !== 'ARCHIVED' ? (
              <Button
                type="button"
                size="sm"
                variant="primary"
                icon={<ShieldCheck className="h-4 w-4" />}
                disabled={approveBusy || mutations.update.isPending}
                onClick={() => void approveScript()}
              >
                {approveBusy || mutations.update.isPending ? 'Đang duyệt…' : 'Duyệt kịch bản'}
              </Button>
            ) : null}
            <Button
              type="button"
              size="sm"
              variant="outline"
              icon={<Copy className="h-4 w-4" />}
              disabled={copyChatGptBusy}
              onClick={() => void copyForChatGpt()}
            >
              Copy cho ChatGPT
            </Button>
            <Button size="sm" variant="soft" icon={<Plus className="h-4 w-4" />} onClick={openCreate}>
              Thêm cảnh
            </Button>
          </div>
        </div>
      </div>

      {data.productionMode === 'FROM_FOOTAGE' ? (
        <div className="rounded-[10px] border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950 sm:text-sm">
          Chế độ từ tư liệu
          {data.sourceFootage?.originalName ? ` — clip: ${data.sourceFootage.originalName}` : ''}. Sắp hỗ trợ phân tích
          AI từ video; hiện chỉ lưu clip nguồn và gán cảnh (4B).
        </div>
      ) : null}

      {data.status === 'DRAFT' && data.productionMode === 'AI_GENERATED' ? (
        <div className="ui-surface px-3 py-2 text-xs text-muted sm:text-sm">
          Bản nháp — kiểm tra lời thoại, hình ảnh và CTA trước khi dựng video.
        </div>
      ) : null}

      <div className="flex flex-col gap-3 lg:grid lg:grid-cols-[minmax(0,7fr)_minmax(0,3fr)] lg:items-start">
        <div className="min-w-0 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-ink sm:text-base">Danh sách cảnh ({scenes.length})</h2>
            {data.productionMode === 'AI_GENERATED' ? (
              <div className="flex flex-wrap items-center justify-end gap-2 text-xs text-muted sm:text-sm">
                <label className="flex items-center gap-2">
                  Tạo ảnh bằng
                  <select
                    className="max-w-full rounded-md border border-line bg-canvas px-2 py-1 text-sm text-ink"
                    value={imageWorkflow}
                    onChange={(event) => setImageWorkflow(event.target.value as SceneImageWorkflowChoice)}
                  >
                    <option value="cloudflare" disabled={!imageGenConfig.data?.cloudflare.available}>
                      Flux Schnell — Tiết kiệm
                    </option>
                    <option value="gemini" disabled={!imageGenConfig.data?.gemini.available}>
                      Gemini — Chất lượng cao
                      {imageGenConfig.data?.gemini.model ? ` (${imageGenConfig.data.gemini.model})` : ''}
                    </option>
                    <option value="adobe">Adobe Firefly — Thủ công</option>
                  </select>
                </label>
                {adobeManual ? (
                  <>
                    <label className="flex items-center gap-2">
                      Model Adobe
                      <select
                        className="max-w-full rounded-md border border-line bg-canvas px-2 py-1 text-sm text-ink"
                        value={adobeModel}
                        onChange={(event) => {
                          const next = event.target.value as AdobeFireflyModelId
                          setAdobeModel(next)
                          saveAdobeFireflyModelPref(next)
                        }}
                      >
                        {ADOBE_FIREFLY_MODEL_OPTIONS.map((opt) => (
                          <option key={opt.id} value={opt.id}>
                            {opt.label} — {opt.hint}
                          </option>
                        ))}
                      </select>
                    </label>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-8"
                      icon={<ExternalLink className="h-3.5 w-3.5" />}
                      onClick={() => window.open(ADOBE_FIREFLY_URL, '_blank', 'noopener,noreferrer')}
                    >
                      Mở Adobe Firefly
                    </Button>
                  </>
                ) : null}
              </div>
            ) : null}
          </div>

          {scenes.length === 0 ? (
            <EmptyState
              title="Chưa có cảnh"
              description="Thêm cảnh rồi sắp xếp bằng nút lên/xuống hoặc kéo thả."
              action={
                <Button variant="soft" onClick={openCreate} icon={<Plus className="h-4 w-4" />}>
                  Thêm cảnh
                </Button>
              }
            />
          ) : (
            <div className="flex flex-col gap-2.5">
              {scenes.map((scene, index) => (
                <article
                  key={scene.id}
                  draggable
                  onDragStart={() => setDraggingId(scene.id)}
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={() => void onDrop(scene.id)}
                  className="ui-surface p-2.5"
                >
                  <div className="flex items-start gap-2.5">
                    <div className="flex w-4 shrink-0 flex-col items-center gap-0.5 pt-0.5">
                      <GripVertical className="h-3.5 w-3.5 cursor-grab text-slate-400" aria-hidden />
                      <span className="text-[11px] font-semibold text-ink tabular-nums leading-none">{index + 1}</span>
                    </div>
                    <div className="aspect-[9/16] w-[2.75rem] shrink-0 overflow-hidden rounded-[8px] border border-line bg-canvas">
                      <SceneSceneThumb
                        scene={scene}
                        alt={scene.visualDescription || `Cảnh ${index + 1}`}
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium leading-snug text-ink">
                        {scene.narration || 'Chưa có lời thoại'}
                      </p>
                      <p className="mt-0.5 text-xs text-muted">
                        {formatClock(scene.duration)}
                        {(scene.renderMediaKind ?? 'IMAGE') === 'VIDEO' ? (
                          scene.footage ? (
                            <>
                              {' · Video '}
                              {scene.footage.width}×{scene.footage.height} · {formatDurationFromMs(scene.footage.durationMs)}
                            </>
                          ) : (
                            ' · Chưa có video MP4'
                          )
                        ) : scene.generatedImage ? (
                          <>
                            {' · '}
                            {scene.generatedImage.width}×{scene.generatedImage.height} · {scene.generatedImage.provider}
                          </>
                        ) : (
                          ' · Chưa chọn ảnh render'
                        )}
                      </p>
                      {(scene.visualDescription || scene.screenText) ? (
                        <details className="mt-1 text-sm text-muted">
                          <summary className="cursor-pointer text-xs font-medium text-ink">Mô tả / chữ màn hình</summary>
                          <p className="mt-0.5 text-xs">{scene.visualDescription || scene.screenText}</p>
                        </details>
                      ) : null}
                    </div>
                  </div>

                  {data.productionMode === 'AI_GENERATED' ? (
                    <SceneSceneMediaControls
                      scene={scene}
                      disabled={
                        imageBusyId === scene.id ||
                        (mutations.patchScene.isPending && mutations.patchScene.variables?.sceneId === scene.id)
                      }
                      busy={imageBusyId === scene.id || mutations.uploadSceneFootage.isPending}
                      onSetMediaKind={(kind) => setSceneMediaKind(scene, kind)}
                      onUploadFootage={(file) => uploadSceneFootage(scene, file)}
                      onClearFootage={async () => {
                        try {
                          await mutations.patchScene.mutateAsync({
                            scriptId: id,
                            sceneId: scene.id,
                            payload: { footageAssetId: null },
                          })
                          toast.success('Đã bỏ gán clip (file vẫn trong thư viện nếu đã upload).')
                        } catch (caught) {
                          toast.error(caught instanceof Error ? caught.message : 'Không bỏ gán được')
                        }
                      }}
                      onOpenLibrary={() => setFootageScene(scene)}
                      onToggleKeepFootageAudio={(enabled) => setKeepFootageAudio(scene, enabled)}
                      onFootageAudioVolumeChange={(percent) => setFootageAudioVolume(scene, percent)}
                    />
                  ) : null}

                  <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5">
                    <div className="flex min-w-0 flex-wrap items-center gap-1">
                      {id && (scene.renderMediaKind ?? 'IMAGE') !== 'VIDEO' ? (
                        <SceneImageGallery
                          embedInFooter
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
                    </div>
                    <div
                      className="flex flex-wrap items-center justify-end gap-1.5"
                      role="toolbar"
                      aria-label={`Thao tác cảnh ${index + 1}`}
                    >
                      {(scene.renderMediaKind ?? 'IMAGE') === 'VIDEO' ? null : adobeManual ? (
                        <Button
                          variant="soft"
                          size="sm"
                          className={sceneActionBtn}
                          disabled={imageBusyId === scene.id}
                          onClick={() => void copyAdobeScenePrompt(scene)}
                          icon={<Copy className={sceneIconSm} strokeWidth={2} />}
                        >
                          Copy prompt Adobe
                        </Button>
                      ) : (
                        <Button
                          variant="soft"
                          size="sm"
                          className={sceneActionBtn}
                          disabled={imageBusyId === scene.id || mutations.generateSceneImage.isPending}
                          onClick={() => void generateImage(scene)}
                          icon={
                            scene.generatedImage ? (
                              <RefreshCw className={sceneIconSm} strokeWidth={2} />
                            ) : (
                              <ImagePlus className={sceneIconSm} strokeWidth={2} />
                            )
                          }
                        >
                          {imageBusyId === scene.id
                            ? 'Đang tạo...'
                            : scene.generatedImage
                              ? 'Tạo lại'
                              : 'Tạo ảnh'}
                        </Button>
                      )}
                      {(scene.renderMediaKind ?? 'IMAGE') !== 'VIDEO' ? (
                      <Button
                        variant="outline"
                        size="sm"
                        type="button"
                        className={cn(sceneActionBtn, 'border-slate-200 bg-white text-slate-700 shadow-none')}
                        disabled={imageBusyId === scene.id}
                        icon={<Upload className={sceneIconSm} strokeWidth={2} />}
                      >
                        <label className="inline-flex cursor-pointer items-center gap-1.5">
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
                      ) : null}
                      <button
                        type="button"
                        className={cn(sceneReorderBtn, buttonFocusSlate)}
                        onClick={() => void move(index, -1)}
                        disabled={index === 0}
                        title="Đưa cảnh lên"
                        aria-label="Đưa cảnh lên"
                      >
                        <ArrowUp className={sceneReorderIcon} strokeWidth={2.25} aria-hidden />
                      </button>
                      <button
                        type="button"
                        className={cn(sceneReorderBtn, buttonFocusSlate)}
                        onClick={() => void move(index, 1)}
                        disabled={index === scenes.length - 1}
                        title="Đưa cảnh xuống"
                        aria-label="Đưa cảnh xuống"
                      >
                        <ArrowDown className={sceneReorderIcon} strokeWidth={2.25} aria-hidden />
                      </button>
                      <Button
                        variant="soft"
                        size="sm"
                        className={sceneActionBtn}
                        onClick={() => openEdit(scene)}
                        icon={<Pencil className={sceneIconSm} strokeWidth={2} />}
                      >
                        Sửa
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className={cn(
                          sceneActionBtn,
                          'border border-red-200 bg-red-50 text-red-700 shadow-none hover:border-red-300 hover:bg-red-100',
                          buttonFocusDanger,
                        )}
                        onClick={() => setPendingDelete(scene)}
                        icon={<Trash2 className={sceneIconSm} strokeWidth={2} />}
                      >
                        Xóa
                      </Button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>

        <aside className="min-w-0 space-y-2 lg:sticky lg:top-3 lg:max-h-[calc(100vh-1.5rem)] lg:overflow-y-auto">
          {sidebarCoverBlock}
          <ScriptRenderPanel
            scriptId={id}
            scenes={scenes}
            activeJobId={renderJobId}
            onJobId={setRenderJobId}
            onError={(message) => toast.error(message)}
            onSuccess={(message) => toast.success(message)}
          />
          <ScriptVideoHistory scriptId={id} scriptTitle={data.title} />
          <Card>
            <CardBody className="p-3 sm:p-4">
              <ScriptPublishingSection ref={publishingRef} scriptId={id} />
            </CardBody>
          </Card>
          <Card>
            <CardBody className="p-3 text-sm sm:p-4">
              <p className="font-semibold text-ink">Nội dung đăng chung</p>
              <p className="mt-0.5 text-xs text-muted">
                Mặc định cho TikTok, Facebook Reels và YouTube Shorts. Chỉnh caption và hashtag, bấm Lưu để ghi — Tạo lại AI
                chỉ đề xuất (chưa lưu DB).
              </p>
              <div className="mt-2 space-y-2">
                <h3 className="sr-only">Caption và hashtag</h3>
                <div>
                  <p className="text-[10px] font-medium tracking-wide text-muted uppercase">Caption</p>
                  <Textarea
                    id="tiktok-caption"
                    className="mt-0.5 min-h-[88px] text-sm"
                    value={tiktokCaptionDraft}
                    onChange={(e) => {
                      setTiktokFieldsTouched(true)
                      setTiktokCaptionDraft(e.target.value)
                    }}
                    placeholder="Hook + ý chính + câu hỏi tương tác"
                  />
                </div>
                <div>
                  <p className="text-[10px] font-medium tracking-wide text-muted uppercase">Hashtag</p>
                  <Input
                    id="tiktok-hashtags"
                    className="mt-0.5 text-sm"
                    value={tiktokHashtagsDraft}
                    onChange={(e) => {
                      setTiktokFieldsTouched(true)
                      setTiktokHashtagsDraft(e.target.value)
                    }}
                    placeholder="#cauca #docau #FishingLab"
                  />
                </div>
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!id || mutations.update.isPending}
                  onClick={() => {
                    if (!id) return
                    const hashtags = tiktokHashtagsDraft
                      .split(/\s+/)
                      .map((t) => t.trim())
                      .filter(Boolean)
                    void mutations.update
                      .mutateAsync({ id, payload: { caption: tiktokCaptionDraft.trim(), hashtags } })
                      .then(() => {
                        setTiktokFieldsTouched(true)
                        toast.success('Đã lưu nội dung đăng chung.')
                      })
                      .catch((caught) => {
                        toast.error(caught instanceof Error ? caught.message : 'Không lưu được caption.')
                      })
                  }}
                >
                  Lưu caption + hashtag
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  icon={<RefreshCw className="h-4 w-4" />}
                  disabled={!id || mutations.regenerateTikTokCaption.isPending}
                  onClick={() => {
                    if (!id) return
                    const runRegen = () => {
                      void mutations.regenerateTikTokCaption
                        .mutateAsync(id)
                        .then((res) => {
                          setTiktokCaptionDraft(res.caption.trim())
                          setTiktokHashtagsDraft((res.hashtags ?? []).join(' '))
                          setTiktokFieldsTouched(true)
                          if (res.meta.warning) {
                            toast.success(
                              `Đề xuất caption + ${res.hashtags.length} hashtag. ${res.meta.warning} — bấm Lưu để ghi.`,
                            )
                          } else {
                            toast.success(
                              `Đề xuất caption + ${res.hashtags.length} hashtag — bấm Lưu để ghi vào kịch bản.`,
                            )
                          }
                        })
                        .catch((caught) => {
                          toast.error(caught instanceof Error ? caught.message : 'Không tạo lại được caption.')
                        })
                    }
                    if (tiktokFieldsTouched) {
                      setTiktokRegenConfirm(true)
                      return
                    }
                    runRegen()
                  }}
                >
                  Tạo lại caption + hashtag (AI)
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  icon={<Copy className="h-4 w-4" />}
                  disabled={
                    !formatTikTokPostCopy(
                      tiktokCaptionDraft,
                      tiktokHashtagsDraft.split(/\s+/).filter(Boolean),
                    )
                  }
                  onClick={() => {
                    const text = formatTikTokPostCopy(
                      tiktokCaptionDraft,
                      tiktokHashtagsDraft.split(/\s+/).filter(Boolean),
                    )
                    if (!text) {
                      toast.error('Chưa có caption hoặc hashtag để sao chép.')
                      return
                    }
                    void copyTextToClipboard(text).then(
                      () => toast.success('Đã sao chép caption và hashtag.'),
                      () => toast.error('Không sao chép được — thử chọn thủ công.'),
                    )
                  }}
                >
                  Sao chép caption
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="soft"
                  icon={<Copy className="h-4 w-4" />}
                  disabled={
                    !formatPublishCopyBlock({
                      title: data.title,
                      caption: tiktokCaptionDraft,
                      hashtags: tiktokHashtagsDraft.split(/\s+/).filter(Boolean),
                    }).trim()
                  }
                  onClick={() => {
                    const text = formatPublishCopyBlock({
                      title: data.title,
                      caption: tiktokCaptionDraft,
                      hashtags: tiktokHashtagsDraft.split(/\s+/).filter(Boolean),
                    })
                    if (!text.trim()) {
                      toast.error('Chưa có nội dung để sao chép.')
                      return
                    }
                    void copyTextToClipboard(text).then(
                      () => toast.success('Đã sao chép toàn bộ nội dung đăng.'),
                      () => toast.error('Không sao chép được — thử chọn thủ công.'),
                    )
                  }}
                >
                  Copy tất cả
                </Button>
              </div>
            </CardBody>
          </Card>
          <EnvironmentPlanCard scriptId={id!} />
          <ProductionQACard scriptId={id!} />
          <ScriptImageQACard scriptId={id!} scriptTitle={data.title} scriptStatus={data.status} />
        </aside>
      </div>

      <ScriptTikTokCoverDialog
        open={coverOpen}
        script={data}
        busy={mutations.uploadTikTokCover.isPending || mutations.deleteTikTokCover.isPending}
        onCopyAdobePrompt={adobeManual ? () => void copyAdobeCoverPrompt() : undefined}
        copyAdobeBusy={copyAdobeCoverBusy}
        onClose={() => setCoverOpen(false)}
        onUpload={async (file) => {
          try {
            await mutations.uploadTikTokCover.mutateAsync({ scriptId: id, file })
            toast.success('Đã lưu ảnh bìa TikTok.')
            autoImageQa.scheduleCoverQa()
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
                payload: { footageAssetId: footageId, renderMediaKind: 'VIDEO' },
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
        open={tiktokRegenConfirm}
        title="Tạo lại caption + hashtag (AI)"
        message="Thay nội dung đang chỉnh sửa bằng đề xuất mới? Chưa lưu vào kịch bản cho đến khi bạn bấm Lưu."
        confirmLabel="Tạo lại"
        onClose={() => setTiktokRegenConfirm(false)}
        onConfirm={() => {
          setTiktokRegenConfirm(false)
          if (!id) return
          void mutations.regenerateTikTokCaption
            .mutateAsync(id)
            .then((res) => {
              setTiktokCaptionDraft(res.caption.trim())
              setTiktokHashtagsDraft((res.hashtags ?? []).join(' '))
              setTiktokFieldsTouched(true)
              toast.success(
                res.meta.warning
                  ? `Đề xuất ${res.hashtags.length} hashtag. ${res.meta.warning} — bấm Lưu để ghi.`
                  : `Đề xuất caption + ${res.hashtags.length} hashtag — bấm Lưu để ghi vào kịch bản.`,
              )
            })
            .catch((caught) => {
              toast.error(caught instanceof Error ? caught.message : 'Không tạo lại được caption.')
            })
        }}
      />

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
