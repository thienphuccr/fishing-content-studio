import { Button } from '@/components/ui/Button'
import { Card, CardFooter, CardToolbar } from '@/components/ui/Card'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { DataTable } from '@/components/ui/DataTable'
import { EmptyState } from '@/components/ui/EmptyState'
import { ErrorState } from '@/components/ui/ErrorState'
import { Input, Label, Select, Textarea } from '@/components/ui/Field'
import { FilterBar } from '@/components/ui/FilterBar'
import { FormDialog } from '@/components/ui/FormDialog'
import { LoadingState } from '@/components/ui/LoadingState'
import { PageHeader } from '@/components/ui/PageHeader'
import { Pagination } from '@/components/ui/Pagination'
import { SearchInput } from '@/components/ui/SearchInput'
import { StatusBadge } from '@/components/ui/StatusBadge'
import { useToast } from '@/components/ui/Toast'
import { formatBytes, formatDateTime, formatDurationLabel } from '@/lib/format'
import { VIDEO_JOB_STATUS_LABEL } from '@/lib/labels'
import type { FootageAsset, VideoJob } from '@/types/api'
import { Clapperboard, Download, Eye, Film, Plus, Trash2, Upload } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ScriptPublishSummary } from '@/features/scripts/ScriptPublishSummary'
import { useScript } from '@/features/scripts/hooks'
import { videoJobCanDelete } from './video-job-delete'
import { videoJobDisplayTitle, videoJobIdeaTitle, videoJobScriptTitle } from './video-job-label'
import { DEFAULT_VIDEO_VOICE, fetchVideoOutputBlob } from './api'
import { useFootage, useFootageMutations, useVideoJobMutations, useVideoJobs } from './hooks'
import { VideoJobScriptCoverThumb } from './VideoJobScriptCoverThumb'

export function VideoPage() {
  const toast = useToast()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const scriptIdFilter = searchParams.get('scriptId') ?? ''
  const filteredScript = useScript(scriptIdFilter || undefined)
  const [jobPage, setJobPage] = useState(1)
  const [footagePage, setFootagePage] = useState(1)
  const [footageSearch, setFootageSearch] = useState('')
  const [creating, setCreating] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [source, setSource] = useState<'library' | 'upload'>('library')
  const [footageId, setFootageId] = useState('')
  const [clip, setClip] = useState<File | null>(null)
  const [uploadClip, setUploadClip] = useState<File | null>(null)
  const [overlayText, setOverlayText] = useState('Fishing Content Studio')
  const [narration, setNarration] = useState('')
  const [pendingDelete, setPendingDelete] = useState<FootageAsset | null>(null)
  const [pendingDeleteJob, setPendingDeleteJob] = useState<VideoJob | null>(null)

  const jobQuery = {
    page: jobPage,
    limit: 10,
    sort: 'createdAt',
    order: 'desc' as const,
    scriptId: scriptIdFilter || undefined,
  }

  const clearScriptFilter = () => {
    const next = new URLSearchParams(searchParams)
    next.delete('scriptId')
    setSearchParams(next, { replace: true })
    setJobPage(1)
  }

  useEffect(() => {
    setJobPage(1)
  }, [scriptIdFilter])
  const footageQuery = {
    page: footagePage,
    limit: 10,
    search: footageSearch,
    sort: 'createdAt',
    order: 'desc' as const,
  }
  const jobs = useVideoJobs(jobQuery)
  const footage = useFootage(footageQuery)
  const picker = useFootage({ page: 1, limit: 100, sort: 'createdAt', order: 'desc' })
  const jobMutations = useVideoJobMutations()
  const footageMutations = useFootageMutations()

  const openCreate = () => {
    const library = picker.data?.data ?? []
    setSource(library.length > 0 ? 'library' : 'upload')
    setFootageId(library[0]?.id ?? '')
    setClip(null)
    setOverlayText('Fishing Content Studio')
    setNarration('')
    setCreating(true)
  }

  const onCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    try {
      if (source === 'library') {
        if (!footageId) {
          toast.error('Hãy chọn clip từ thư viện hoặc tải clip mới.')
          return
        }
        const created = await jobMutations.create.mutateAsync({
          footageId,
          overlayText,
          narration,
          voiceName: DEFAULT_VIDEO_VOICE,
        })
        toast.success('Đã tạo job từ clip trong thư viện.')
        setCreating(false)
        navigate(`/video/${created.id}`)
        return
      }
      if (!clip) {
        toast.error('Hãy chọn clip câu cá thật (MP4, MOV, MKV hoặc WebM).')
        return
      }
      const created = await jobMutations.create.mutateAsync({
        clip,
        overlayText,
        narration,
        voiceName: DEFAULT_VIDEO_VOICE,
      })
      toast.success('Đã tạo job. Worker đang xếp hàng render.')
      setCreating(false)
      setClip(null)
      navigate(`/video/${created.id}`)
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : 'Không tạo được video job')
    }
  }

  const onUpload = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!uploadClip) {
      toast.error('Hãy chọn clip câu cá thật để đưa vào thư viện.')
      return
    }
    try {
      await footageMutations.upload.mutateAsync(uploadClip)
      toast.success('Đã thêm clip vào thư viện.')
      setUploading(false)
      setUploadClip(null)
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : 'Không tải được clip')
    }
  }

  const onDelete = async () => {
    if (!pendingDelete) return
    try {
      await footageMutations.remove.mutateAsync(pendingDelete.id)
      toast.success('Đã xóa clip.')
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : 'Không xóa được clip')
    }
  }

  const onDeleteJob = async () => {
    if (!pendingDeleteJob) return
    try {
      await jobMutations.remove.mutateAsync(pendingDeleteJob.id)
      toast.success('Đã xóa video.')
      setPendingDeleteJob(null)
    } catch (caught) {
      toast.error(caught instanceof Error ? caught.message : 'Không xóa được video')
    }
  }

  if (jobs.isLoading && footage.isLoading) return <LoadingState />
  if (jobs.isError) {
    return (
      <ErrorState
        message={jobs.error instanceof Error ? jobs.error.message : 'Không tải được video job'}
        onRetry={() => void jobs.refetch()}
      />
    )
  }

  const jobRows = jobs.data?.data ?? []
  const footageRows = footage.data?.data ?? []
  const pickerRows = picker.data?.data ?? []

  return (
    <div className="space-y-4">
      <PageHeader
        title="Video Studio"
        description="Thư viện clip câu cá và job render 1080×1920. Có thể nhập lời thoại tiếng Việt để gắn giọng nữ HoaiMy và phụ đề. Không đăng TikTok."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" icon={<Upload className="h-4 w-4" />} onClick={() => setUploading(true)}>
              Tải clip
            </Button>
            <Button variant="soft" icon={<Plus className="h-4 w-4" />} onClick={openCreate}>
              Tạo video
            </Button>
          </div>
        }
      />

      <Card>
        <CardToolbar>
          {scriptIdFilter ? (
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2 text-sm">
              <p className="text-muted">
                Lọc theo kịch bản:{' '}
                <span className="font-medium text-foreground">
                  {filteredScript.data?.title ?? scriptIdFilter}
                </span>
              </p>
              <Button variant="ghost" size="sm" onClick={clearScriptFilter}>
                Bỏ lọc kịch bản
              </Button>
            </div>
          ) : null}
          <div className="flex flex-col gap-1">
            <h2 className="text-sm font-semibold text-ink">Danh sách video đã dựng</h2>
            <FilterBar>
              <p className="text-sm text-muted">Video job theo tài khoản đang đăng nhập.</p>
            </FilterBar>
          </div>
        </CardToolbar>
        {jobRows.length === 0 ? (
          <EmptyState
            icon={<Clapperboard className="h-5 w-5" />}
            title="Chưa có video job"
            description="Chọn clip từ thư viện hoặc tải clip mới. Có lời thoại thì worker tạo giọng đọc rồi dựng video."
            action={
              <Button variant="soft" onClick={openCreate}>
                Tạo video
              </Button>
            }
          />
        ) : (
          <DataTable
            rows={jobRows}
            sort="createdAt"
            order="desc"
            onRowClick={(row) => navigate(`/video/${row.id}`)}
            columns={[
              {
                key: 'title',
                header: 'Tên video',
                className: 'max-w-xs',
                render: (row: VideoJob) => (
                  <div className="flex min-w-0 items-center gap-2">
                    <VideoJobScriptCoverThumb scriptId={row.script?.id ?? row.scriptId} />
                    <span className="min-w-0 truncate font-medium text-ink" title={videoJobDisplayTitle(row)}>
                      {videoJobDisplayTitle(row)}
                    </span>
                  </div>
                ),
              },
              {
                key: 'idea',
                header: 'Chủ đề gốc',
                className: 'max-w-[10rem]',
                render: (row: VideoJob) => {
                  const title = videoJobIdeaTitle(row)
                  if (!title || !row.script?.idea?.id) return <span className="text-muted">—</span>
                  return (
                    <Link
                      to="/ideas"
                      className="block truncate text-indigo-700 hover:text-indigo-800 hover:underline"
                      title={title}
                      onClick={(event) => event.stopPropagation()}
                    >
                      {title}
                    </Link>
                  )
                },
              },
              {
                key: 'script',
                header: 'Kịch bản nguồn',
                className: 'max-w-[10rem]',
                render: (row: VideoJob) => {
                  const title = videoJobScriptTitle(row)
                  if (!title || !row.script?.id) return <span className="text-muted">—</span>
                  return (
                    <Link
                      to={`/scripts/${row.script.id}`}
                      className="block truncate text-indigo-700 hover:text-indigo-800 hover:underline"
                      title={title}
                      onClick={(event) => event.stopPropagation()}
                    >
                      {title}
                    </Link>
                  )
                },
              },
              {
                key: 'tiktok',
                header: 'TikTok',
                render: (row: VideoJob) =>
                  row.script ? (
                    <ScriptPublishSummary status={row.script.status} publishInfo={row.script.publishInfo} />
                  ) : (
                    <span className="text-xs text-muted">—</span>
                  ),
              },
              {
                key: 'status',
                header: 'Trạng thái',
                render: (row) => <StatusBadge value={row.status} label={VIDEO_JOB_STATUS_LABEL[row.status]} />,
              },
              {
                key: 'createdAt',
                header: 'Tạo lúc',
                sortable: true,
                render: (row) => formatDateTime(row.createdAt),
              },
              {
                key: 'actions',
                header: '',
                render: (row: VideoJob) => (
                  <div className="flex justify-end gap-1" onClick={(event) => event.stopPropagation()}>
                    <Button
                      variant="ghost"
                      size="sm"
                      icon={<Eye className="h-4 w-4" />}
                      onClick={() => navigate(`/video/${row.id}`)}
                    >
                      Xem
                    </Button>
                    {row.status === 'PREVIEW_READY' ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        icon={<Download className="h-4 w-4" />}
                        onClick={() =>
                          void fetchVideoOutputBlob(row.id)
                            .then((blob) => {
                              const url = URL.createObjectURL(blob)
                              const link = document.createElement('a')
                              link.href = url
                              link.download = `${videoJobDisplayTitle(row)}.mp4`
                              link.click()
                              URL.revokeObjectURL(url)
                            })
                            .catch((caught) => {
                              toast.error(caught instanceof Error ? caught.message : 'Không tải được MP4')
                            })
                        }
                      >
                        Tải MP4
                      </Button>
                    ) : null}
                    {videoJobCanDelete(row.status) ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        icon={<Trash2 className="h-4 w-4" />}
                        onClick={() => setPendingDeleteJob(row)}
                      >
                        Xóa
                      </Button>
                    ) : null}
                  </div>
                ),
              },
            ]}
          />
        )}
        <CardFooter>
          <Pagination
            page={jobs.data?.pagination.page ?? jobPage}
            totalPages={jobs.data?.pagination.totalPages ?? 0}
            total={jobs.data?.pagination.total ?? 0}
            limit={jobs.data?.pagination.limit ?? 10}
            onPage={setJobPage}
          />
        </CardFooter>
      </Card>

      <Card>
        <CardToolbar>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-sm font-semibold text-ink">Thư viện clip</h2>
              <p className="mt-1 text-sm text-muted">Clip đã tải được dùng lại cho nhiều video job.</p>
            </div>
            <FilterBar>
              <SearchInput
                value={footageSearch}
                onChange={(value) => {
                  setFootageSearch(value)
                  setFootagePage(1)
                }}
                placeholder="Tìm tên clip..."
              />
            </FilterBar>
          </div>
        </CardToolbar>
        {footage.isLoading ? (
          <LoadingState />
        ) : footage.isError ? (
          <ErrorState
            message={footage.error instanceof Error ? footage.error.message : 'Không tải được thư viện'}
            onRetry={() => void footage.refetch()}
          />
        ) : footageRows.length === 0 ? (
          <EmptyState
            compact
            icon={<Film className="h-4 w-4" />}
            title="Chưa có clip trong thư viện"
            description="Dùng nút Tải clip ở trên khi cần thêm clip câu cá."
          />
        ) : (
          <DataTable
            rows={footageRows}
            sort="createdAt"
            order="desc"
            columns={[
              {
                key: 'originalName',
                header: 'Clip',
                className: 'max-w-xs',
                render: (row: FootageAsset) => (
                  <span className="block truncate" title={row.originalName}>
                    {row.originalName}
                  </span>
                ),
              },
              {
                key: 'format',
                header: 'Định dạng',
                render: (row) => (row.format || '—').toUpperCase(),
              },
              {
                key: 'resolution',
                header: 'Độ phân giải',
                render: (row) => (row.width ? `${row.width}×${row.height}` : '—'),
              },
              {
                key: 'durationMs',
                header: 'Thời lượng',
                render: (row) => (row.durationMs ? formatDurationLabel(row.durationMs / 1000) : '—'),
              },
              {
                key: 'sizeBytes',
                header: 'Dung lượng',
                render: (row) => formatBytes(row.sizeBytes),
              },
              {
                key: 'createdAt',
                header: 'Tải lúc',
                render: (row) => formatDateTime(row.createdAt),
              },
              {
                key: 'actions',
                header: '',
                render: (row) => (
                  <Button
                    variant="ghost"
                    size="sm"
                    icon={<Trash2 className="h-4 w-4" />}
                    onClick={(event) => {
                      event.stopPropagation()
                      setPendingDelete(row)
                    }}
                  >
                    Xóa
                  </Button>
                ),
              },
            ]}
          />
        )}
        {footageRows.length > 0 ? (
          <CardFooter>
            <Pagination
              page={footage.data?.pagination.page ?? footagePage}
              totalPages={footage.data?.pagination.totalPages ?? 0}
              total={footage.data?.pagination.total ?? 0}
              limit={footage.data?.pagination.limit ?? 10}
              onPage={setFootagePage}
            />
          </CardFooter>
        ) : null}
      </Card>

      <FormDialog
        open={uploading}
        title="Tải clip vào thư viện"
        submitLabel="Tải lên"
        submitting={footageMutations.upload.isPending}
        onClose={() => setUploading(false)}
        onSubmit={onUpload}
      >
        <div>
          <Label htmlFor="libraryClip">Clip câu cá</Label>
          <Input
            id="libraryClip"
            type="file"
            accept="video/mp4,video/quicktime,video/webm,video/x-matroska,.mp4,.mov,.mkv,.webm,.m4v"
            onChange={(event) => setUploadClip(event.target.files?.[0] ?? null)}
          />
          <p className="mt-1 text-xs text-muted">MP4, MOV, MKV hoặc WebM. Metadata lấy từ ffprobe, không tin tên file.</p>
        </div>
      </FormDialog>

      <FormDialog
        open={creating}
        title="Tạo video"
        submitLabel="Tạo job"
        submitting={jobMutations.create.isPending}
        onClose={() => setCreating(false)}
        onSubmit={onCreate}
      >
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" variant={source === 'library' ? 'secondary' : 'outline'} onClick={() => setSource('library')}>
            Chọn từ thư viện
          </Button>
          <Button type="button" size="sm" variant={source === 'upload' ? 'secondary' : 'outline'} onClick={() => setSource('upload')}>
            Tải clip mới
          </Button>
        </div>
        {source === 'library' ? (
          <div>
            <Label htmlFor="footageId">Clip có sẵn</Label>
            <Select id="footageId" value={footageId} onChange={(event) => setFootageId(event.target.value)}>
              <option value="">Chọn clip</option>
              {pickerRows.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.originalName}
                </option>
              ))}
            </Select>
            {pickerRows.length === 0 ? (
              <p className="mt-1 text-xs text-muted">Thư viện trống. Hãy tải clip mới hoặc dùng tab Tải clip mới.</p>
            ) : null}
          </div>
        ) : (
          <div>
            <Label htmlFor="clip">Clip câu cá</Label>
            <Input
              id="clip"
              type="file"
              accept="video/mp4,video/quicktime,video/webm,video/x-matroska,.mp4,.mov,.mkv,.webm,.m4v"
              onChange={(event) => setClip(event.target.files?.[0] ?? null)}
            />
            <p className="mt-1 text-xs text-muted">Clip này cũng được lưu vào thư viện để dùng lại.</p>
          </div>
        )}
        <div>
          <Label htmlFor="narration">Lời thoại tiếng Việt</Label>
          <Textarea
            id="narration"
            value={narration}
            maxLength={800}
            rows={4}
            placeholder="Nhập lời đọc. Để trống nếu chỉ dựng clip với chữ mẫu như Bước 1–2."
            onChange={(event) => setNarration(event.target.value)}
          />
          <p className="mt-1 text-xs text-muted">Giọng nữ mặc định: HoaiMy (vi-VN-HoaiMyNeural). Tối đa 800 ký tự.</p>
        </div>
        {narration.trim() ? null : (
          <div>
            <Label htmlFor="overlayText">Chữ mẫu trên video</Label>
            <Input
              id="overlayText"
              value={overlayText}
              maxLength={80}
              onChange={(event) => setOverlayText(event.target.value)}
            />
          </div>
        )}
      </FormDialog>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Xóa clip?"
        message={`Xóa “${pendingDelete?.originalName ?? 'clip'}” khỏi thư viện? Clip đang được video job dùng sẽ không xóa được.`}
        confirmLabel="Xóa"
        danger
        onClose={() => setPendingDelete(null)}
        onConfirm={() => {
          void onDelete()
        }}
      />

      <ConfirmDialog
        open={Boolean(pendingDeleteJob)}
        title="Xóa video?"
        message={`Xóa “${pendingDeleteJob ? videoJobDisplayTitle(pendingDeleteJob) : 'video'}” khỏi Video Studio? File MP4 riêng của job sẽ bị xóa; kịch bản, chủ đề và clip gốc giữ nguyên.`}
        confirmLabel="Xóa"
        danger
        onClose={() => setPendingDeleteJob(null)}
        onConfirm={() => {
          void onDeleteJob()
        }}
      />
    </div>
  )
}
