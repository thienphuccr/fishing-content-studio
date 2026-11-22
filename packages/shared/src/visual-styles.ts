export const VISUAL_STYLES = ['CINEMATIC_3D', 'REALISTIC', 'EDUCATIONAL_3D'] as const

export type VisualStyle = (typeof VISUAL_STYLES)[number]

export const VISUAL_STYLE_LABELS: Record<VisualStyle, string> = {
  CINEMATIC_3D: 'Hoạt hình 3D điện ảnh',
  REALISTIC: 'Ảnh chân thực',
  EDUCATIONAL_3D: 'Minh họa 3D giáo dục',
}

export const VISUAL_STYLE_PROMPT: Record<VisualStyle, string> = {
  CINEMATIC_3D:
    'Cinematic 3D animation style, mature color grading, polished lighting, depth of field, not childish cartoon.',
  REALISTIC:
    'Photorealistic documentary style, natural colors, believable Vietnamese outdoor or indoor scenes, no CGI look.',
  EDUCATIONAL_3D:
    'Clean 3D educational illustration, clear subject focus, soft light, infographic-friendly but not cluttered.',
}

export const DEFAULT_VISUAL_STYLE: VisualStyle = 'CINEMATIC_3D'

export function isVisualStyle(value: string): value is VisualStyle {
  return (VISUAL_STYLES as readonly string[]).includes(value)
}

export function defaultVisualStyleForPillar(pillar?: string, category?: string): VisualStyle {
  const p = (pillar || '').toUpperCase()
  const c = (category || '').toUpperCase()
  if (p === 'FISHING_GEAR' || c.includes('GEAR') || c.includes('PRODUCT')) return 'REALISTIC'
  if (p === 'FISH_CARE' || p === 'FISH_FARMING') return 'EDUCATIONAL_3D'
  return DEFAULT_VISUAL_STYLE
}