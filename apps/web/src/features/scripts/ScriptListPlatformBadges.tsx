import { POST_PLATFORM_LABEL } from '@/lib/labels'
import { isValidHttpUrl } from '@fcs/shared'
import type { PostPlatform } from '@/types/api'

export type ScriptPlatformPublishSummary = {
  platform: PostPlatform
  statusLabel: string
  postUrl: string | null
}

export function ScriptListPlatformBadges({ rows }: { rows: ScriptPlatformPublishSummary[] | undefined }) {
  if (!rows?.length) return null
  return (
    <ul className="mt-1 space-y-0.5 text-[10px] text-slate-600">
      {rows.map((row) => (
        <li key={row.platform} title={`${POST_PLATFORM_LABEL[row.platform]}: ${row.statusLabel}`}>
          <span className="font-medium">{POST_PLATFORM_LABEL[row.platform].split(' ')[0]}:</span>{' '}
          {row.statusLabel}
          {isValidHttpUrl(row.postUrl) ? (
            <>
              {' '}
              <a
                href={row.postUrl!}
                target="_blank"
                rel="noreferrer"
                className="text-indigo-600 hover:underline"
                onClick={(e) => e.stopPropagation()}
              >
                ↗
              </a>
            </>
          ) : null}
        </li>
      ))}
    </ul>
  )
}