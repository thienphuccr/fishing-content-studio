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
import { ArrowDown, ArrowLeft, ArrowUp, GripVertical, Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useParams } from 'react-router-dom'
import { useScript, useScriptMutations } from './hooks'
import { sceneFormSchema, type SceneFormValues } from './schema'

export function ScriptDetailPage() {
  const { id } = useParams()
  const toast = useToast()
  const { data, isLoading, isError, error, refetch } = useScript(id)
  const mutations = useScriptMutations()
  const [editing, setEditing] = useState<ScriptScene | null | 'new'>(null)
  const [pendingDelete, setPendingDelete] = useState<ScriptScene | null>(null)
  const [draggingId, setDraggingId] = useState<string | null>(null)
  const form = useForm<SceneFormValues>({
    resolver: zodResolver(sceneFormSchema),
    defaultValues: emptyScene(),
  })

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

      {data.status === 'DRAFT' ? (
        <div className="rounded-[12px] border border-line bg-canvas px-4 py-3 text-sm text-muted">
          Bản nháp — hãy kiểm tra lời thoại, hình ảnh và CTA trước khi dựng video. Nội dung AI chỉ là gợi ý.
        </div>
      ) : null}

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <StatusBadge value={data.status} label={SCRIPT_STATUS_LABEL[data.status]} />
        <span className="text-sm text-muted">Danh sách cảnh ({scenes.length})</span>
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
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead>
              <tr className="border-b border-line">
                <th className="w-12 px-3 py-3 text-[11px] font-semibold tracking-wide text-muted uppercase">#</th>
                <th className="px-3 py-3 text-[11px] font-semibold tracking-wide text-muted uppercase">Tiêu đề cảnh</th>
                <th className="px-3 py-3 text-[11px] font-semibold tracking-wide text-muted uppercase">Thời lượng</th>
                <th className="px-3 py-3 text-[11px] font-semibold tracking-wide text-muted uppercase">Mô tả</th>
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
                  <td className="px-3 py-4 align-middle">
                    <div className="flex flex-wrap justify-end gap-1">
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
