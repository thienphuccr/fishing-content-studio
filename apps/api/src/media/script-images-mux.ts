export function buildScriptImagesMuxVideoFilter(burnSubtitles: boolean, subtitlesFilter: string): string {
  if (!burnSubtitles) return 'format=yuv420p'
  return ['format=yuv420p', subtitlesFilter].join(',')
}