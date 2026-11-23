export type VideoTransitionPresetChoice =
  | 'none'
  | 'gentle'
  | 'dynamic'
  | 'light_rotate'
  | 'random'

export const VIDEO_TRANSITION_PRESET_OPTIONS: Array<{
  value: VideoTransitionPresetChoice
  label: string
}> = [
  { value: 'none', label: 'Không hiệu ứng' },
  { value: 'gentle', label: 'Nhẹ nhàng (mặc định)' },
  { value: 'dynamic', label: 'Năng động' },
  { value: 'light_rotate', label: 'Fade nhanh' },
  { value: 'random', label: 'Ngẫu nhiên' },
]

const LABEL_BY_VALUE = Object.fromEntries(
  VIDEO_TRANSITION_PRESET_OPTIONS.map((o) => [o.value, o.label]),
) as Record<VideoTransitionPresetChoice, string>

/** Nhãn hiển thị theo giá trị đã lưu trên VideoJob (ví dụ light_rotate → Fade nhanh). */
export function videoTransitionPresetLabel(preset?: string | null): string {
  if (!preset) return 'Nhẹ nhàng (mặc định)'
  return LABEL_BY_VALUE[preset as VideoTransitionPresetChoice] ?? preset
}