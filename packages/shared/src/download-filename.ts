/** Tên file tải xuống an toàn từ tiêu đề tiếng Việt (không dùng làm path storage). */
export function scriptVideoDownloadName(title: string, version: number, ext = 'mp4'): string {
  const base =
    title
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'video'
  const safeVersion = Math.max(1, Math.min(999, Math.round(version)))
  return `${base}_v${safeVersion}.${ext}`
}