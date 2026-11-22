export const COVER_STORED_NAME = 'cover.png'

export type ScriptTikTokCoverMeta = {
  mimeType: string
  width: number
  height: number
  sizeBytes: number
  updatedAt: string | null
  previewUrl: string
}

type CoverDbFields = {
  tiktokCoverStoredName: string
  tiktokCoverMimeType: string
  tiktokCoverWidth: number
  tiktokCoverHeight: number
  tiktokCoverSizeBytes: number
  tiktokCoverUpdatedAt: Date | null
}

export function mapScriptTikTokCover(scriptId: string, row: CoverDbFields): ScriptTikTokCoverMeta | null {
  if (!row.tiktokCoverStoredName) return null
  return {
    mimeType: row.tiktokCoverMimeType || 'image/png',
    width: row.tiktokCoverWidth,
    height: row.tiktokCoverHeight,
    sizeBytes: row.tiktokCoverSizeBytes,
    updatedAt: row.tiktokCoverUpdatedAt?.toISOString() ?? null,
    previewUrl: `/scripts/${scriptId}/tiktok-cover/file`,
  }
}

export function presentScriptTiktokCover<T extends { id: string }>(row: T & Partial<CoverDbFields>) {
  const coverFields: CoverDbFields = {
    tiktokCoverStoredName: row.tiktokCoverStoredName ?? '',
    tiktokCoverMimeType: row.tiktokCoverMimeType ?? '',
    tiktokCoverWidth: row.tiktokCoverWidth ?? 0,
    tiktokCoverHeight: row.tiktokCoverHeight ?? 0,
    tiktokCoverSizeBytes: row.tiktokCoverSizeBytes ?? 0,
    tiktokCoverUpdatedAt: row.tiktokCoverUpdatedAt ?? null,
  }
  const {
    tiktokCoverStoredName: _a,
    tiktokCoverMimeType: _b,
    tiktokCoverWidth: _c,
    tiktokCoverHeight: _d,
    tiktokCoverSizeBytes: _e,
    tiktokCoverUpdatedAt: _f,
    ...rest
  } = row
  return {
    ...rest,
    tiktokCover: mapScriptTikTokCover(row.id, coverFields),
  }
}