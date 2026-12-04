import { cn } from '@/lib/cn'
import { POST_PLATFORM_LABEL } from '@/lib/labels'
import type { PostPlatform } from '@/types/api'

const CHIP: Record<PostPlatform, { short: string; className: string }> = {
  TIKTOK: { short: 'TT', className: 'bg-ink text-white' },
  YOUTUBE_SHORTS: { short: 'YT', className: 'bg-red-600 text-white' },
  FACEBOOK_REELS: { short: 'FB', className: 'bg-blue-600 text-white' },
}

export function CalendarPlatformChip({ platform, className }: { platform: PostPlatform; className?: string }) {
  const chip = CHIP[platform]
  return (
    <span
      title={POST_PLATFORM_LABEL[platform]}
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded px-1 py-px text-[9px] font-bold leading-none',
        chip.className,
        className,
      )}
    >
      {chip.short}
    </span>
  )
}