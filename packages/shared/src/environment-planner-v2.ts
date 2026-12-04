/**
 * Visual Environment Planner V2 — chọn bối cảnh theo nội dung, không khóa một hồ cho mọi video.
 * Không gọi Gemini. Lịch sử chỉ dùng khi caller truyền primaryEnvironment đã lưu.
 */

export type EnvironmentMode = 'AUTO' | 'MANUAL'

export type SceneEnvironmentInput = {
  sceneOrder: number
  narration: string
  visualDescription?: string
  imagePromptEn?: string
}

export type EnvironmentPlanInput = {
  title: string
  hook?: string
  narrations?: string[]
  scenes?: SceneEnvironmentInput[]
  /** Gợi ý nhóm, không bắt buộc và không map cứng. */
  topicHint?: string
  visualBibleSetting?: string | null
  recentPrimaryEnvironments?: string[]
  manual?: {
    primaryEnvironment: string
    environmentDescription?: string
  }
}

export type SceneEnvironmentAssignment = {
  sceneOrder: number
  environment: string
  kind: 'primary' | 'technical_insert' | 'no_human'
  includeHuman: boolean
}

export type EnvironmentPlan = {
  environmentMode: EnvironmentMode
  primaryEnvironment: string
  secondaryEnvironments: string[]
  environmentDescription: string
  environmentReason: string
  visualContinuityRules: string[]
  sceneEnvironmentAssignments: SceneEnvironmentAssignment[]
  confidence: 'high' | 'medium' | 'low'
  warnings: string[]
}

type Candidate = {
  id: string
  label: string
  description: string
  score: number
  hard: boolean
  signals?: string[]
}

const OFFSHORE_FIELD_PATTERNS =
  /câu ngâm|ngâm biển|biển sâu|slow jig|slow-jig|jigging|ngoài khơi|tàu câu|trên tàu|boong tàu|boong|khơi|độ sâu|tầng sâu|mét sâu|\d+\s*[-–]\s*\d+\s*m\b|thả mồi|kéo nhịp|nhịp kéo/i

const FIELD_FISHING_ACTION =
  /thả câu|thả mồi|kéo (cá|nhịp)?|nhịp (kéo|câu)?|dòng chảy|cắn cá|mồi (sống|giả)|cần thủ|angler/i

const GEAR_WORKBENCH_PATTERNS =
  /bảo dưỡng máy|tháo lắp|trên bàn|bàn thao tác|so sánh.*(dây|pe|braid)|thắt nút|knot\b|review đồ|macro|bó sợi|bện thành/i

const CANDIDATE_DEFS: Array<{
  id: string
  label: string
  description: string
  patterns: RegExp
}> = [
  {
    id: 'tackle_bench',
    label: 'Bàn thiết bị / bảo dưỡng',
    description: 'Bàn thao tác hoặc macro so sánh/bảo dưỡng đồ câu — không mặc định khi cảnh chính là thực hành trên tàu/biển.',
    patterns: GEAR_WORKBENCH_PATTERNS,
  },
  {
    id: 'sea',
    label: 'Biển / tàu câu ngoài khơi',
    description: 'Boong tàu, vùng biển và kỹ thuật câu nước mặn (kể cả ngâm/jig sâu) — không đổi sang bàn kỹ thuật làm primary.',
    patterns:
      /biển|mực|bạch tuộc|tàu câu|cảng|nước mặn|lure biển|câu biển|câu ngâm|ngâm biển|biển sâu|slow jig|jigging|ngoài khơi|boong|khơi/i,
  },
  {
    id: 'river',
    label: 'Sông / suối',
    description: 'Bờ sông hoặc suối nước ngọt chảy, không chuyển sang biển hay hồ dịch vụ.',
    patterns: /sông|suối|kênh|nước chảy|câu sông|bờ sông/i,
  },
  {
    id: 'freshwater_still',
    label: 'Hồ / ao nước ngọt',
    description: 'Bờ hồ hoặc ao khi nội dung thực sự nói về câu nước ngọt tĩnh.',
    patterns: /hồ câu|ven hồ|bờ hồ|ao câu|hồ nước|câu hồ|dịch vụ/i,
  },
  {
    id: 'farm',
    label: 'Ao nuôi',
    description: 'Bờ ao nuôi, dụng cụ cho ăn hoặc sục khí.',
    patterns: /ao nuôi|nuôi cá|bờ ao|mật độ|sục khí|cho ăn|mặt nước ao|quản lý ao/i,
  },
  {
    id: 'aquarium',
    label: 'Bể cá cảnh',
    description: 'Bể kính, mặt nước và thiết bị lọc trong nhà.',
    patterns: /bể cá|cá cảnh|lọc nước|hồ kính/i,
  },
  {
    id: 'habitat',
    label: 'Môi trường sống loài',
    description: 'Nơi loài sinh sống thực tế, tài liệu tự nhiên, không mặc định cần thủ bên hồ.',
    patterns: /loài|sinh thái|hành vi|môi trường sống|đường bên/i,
  },
]

export type EnvironmentPlannerDebug = {
  title: string
  textSample: string
  offshoreFieldHits: number
  fieldActionHits: number
  gearBenchHits: number
  ranked: Array<{ id: string; label: string; score: number; hard: boolean; signals: string[] }>
  chosenPrimaryId: string
}

function blobOf(input: EnvironmentPlanInput): string {
  return [
    input.title,
    input.hook ?? '',
    input.topicHint ?? '',
    input.visualBibleSetting?.trim() ?? '',
    ...(input.narrations ?? []),
    ...(input.scenes ?? []).flatMap((s) => [s.narration, s.visualDescription ?? '', s.imagePromptEn ?? '']),
  ].join(' ')
}

function countPatternMatches(text: string, pattern: RegExp): number {
  return text.match(new RegExp(pattern.source, pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`))?.length ?? 0
}

function collectPatternSignals(text: string, pattern: RegExp): string[] {
  const re = new RegExp(pattern.source, pattern.flags.includes('i') ? 'gi' : 'g')
  const hits = text.match(re) ?? []
  return [...new Set(hits.map((h) => h.trim().toLowerCase()).filter(Boolean))].slice(0, 12)
}

function scoreCandidates(text: string): Candidate[] {
  const offshore = countPatternMatches(text, OFFSHORE_FIELD_PATTERNS)
  const fieldAction = countPatternMatches(text, FIELD_FISHING_ACTION)
  const maritimePractice = offshore + fieldAction

  return CANDIDATE_DEFS.map((def) => {
    const signals = collectPatternSignals(text, def.patterns)
    let score = signals.length

    if (def.id === 'sea') {
      score += offshore * 2
      if (fieldAction > 0 && score > 0) score += 1
      if (/ngâm|jig|khơi|boong|tàu/.test(text)) score += 2
    }

    if (def.id === 'tackle_bench') {
      const explicitBench = countPatternMatches(
        text,
        /trên bàn|bàn thao tác|bảo dưỡng máy|so sánh.*(dây|pe|braid)|thắt nút|macro.*(bó sợi|dây|khoen)/i,
      )
      const farmCtx = /ao nuôi|nuôi cá|bờ ao|sục khí|cho ăn cá|mặt nước ao/i.test(text)
      const gearLoose = countPatternMatches(text, /\bdây\b|\bpe\b|khoen|cuộn|máy câu|reel\b/gi)
      if (maritimePractice >= 1) {
        score += Math.min(1, Math.floor(gearLoose / 4))
      } else if (explicitBench > 0) {
        score += explicitBench + Math.min(1, Math.floor(gearLoose / 5))
      } else if (!farmCtx) {
        score += Math.min(2, gearLoose)
      } else {
        score = Math.max(score, explicitBench)
      }
      if (farmCtx && explicitBench === 0) score = Math.min(score, signals.length > 0 ? 1 : 0)
    }

    const hard =
      score > 0 &&
      (def.id === 'sea'
        ? maritimePractice >= 1 || /biển|tàu|ngâm/.test(text)
        : def.id === 'river'
          ? /sông|suối/.test(text)
          : def.id === 'freshwater_still'
            ? /hồ câu|ven hồ|câu hồ/.test(text)
            : def.id === 'farm'
              ? /ao nuôi|nuôi cá|bờ ao/.test(text)
              : false)

    return {
      id: def.id,
      label: def.label,
      description: def.description,
      score,
      hard,
      signals,
    }
  }).filter((c) => c.score > 0)
}

function pickPrimaryCandidate(ranked: Candidate[], text: string): Candidate | undefined {
  if (ranked.length === 0) return undefined
  const sorted = [...ranked].sort((a, b) => b.score - a.score || Number(b.hard) - Number(a.hard))

  const offshore = countPatternMatches(text, OFFSHORE_FIELD_PATTERNS)
  const sea = sorted.find((c) => c.id === 'sea')
  const bench = sorted.find((c) => c.id === 'tackle_bench')
  const fieldSite = sorted.find(
    (c) => ['farm', 'freshwater_still', 'river', 'aquarium', 'habitat'].includes(c.id) && (c.hard || c.score >= 2),
  )

  if (offshore >= 1 && sea) {
    const benchScore = bench?.score ?? 0
    if (sea.score >= benchScore - 1 || sea.hard) return sea
  }

  if (
    fieldSite &&
    bench &&
    bench.score >= fieldSite.score &&
    !/trên bàn|bàn thao tác|bảo dưỡng máy/.test(text)
  ) {
    return fieldSite
  }

  if (/so sánh.*(dây|pe)|bảo dưỡng máy|trên bàn|bàn thao tác/i.test(text) && bench && offshore === 0) {
    return bench
  }

  return sorted[0]
}

function sceneOmitsHuman(scene: SceneEnvironmentInput): boolean {
  const blob = `${scene.visualDescription ?? ''} ${scene.imagePromptEn ?? ''} ${scene.narration}`
  const withoutNegation = blob.replace(/no anglers?/gi, '').replace(/không người/gi, '')
  return (
    /không người|no anglers?|macro|cận cảnh dây|khoen/i.test(blob) &&
    !/cần thủ|angler|tay người/i.test(withoutNegation)
  )
}

function isTechnicalInsert(blob: string): boolean {
  return (
    /trên bàn|bàn thao tác|bảo dưỡng máy|so sánh.*(dây|pe)/i.test(blob) ||
    (/macro|cận cảnh/i.test(blob) && /dây|khoen|cuộn|bó sợi|nút|reel\b/i.test(blob))
  )
}

function isOnWaterAction(blob: string): boolean {
  return /thả|kéo|nhịp|dòng|độ sâu|mồi|cắn|ngâm|\d+\s*m\b/i.test(blob)
}

function assignSceneEnvironment(primary: Candidate, scene: SceneEnvironmentInput): SceneEnvironmentAssignment {
  const blob = `${scene.narration} ${scene.visualDescription ?? ''} ${scene.imagePromptEn ?? ''}`
  const noHuman = sceneOmitsHuman(scene)
  const technical = isTechnicalInsert(blob)

  if (primary.id === 'sea') {
    if (noHuman) {
      return {
        sceneOrder: scene.sceneOrder,
        environment: 'Boong tàu — macro thiết bị (cùng tàu, ánh sáng nhất quán)',
        kind: 'no_human',
        includeHuman: false,
      }
    }
    if (technical && !isOnWaterAction(blob)) {
      return {
        sceneOrder: scene.sceneOrder,
        environment: 'Boong tàu — góc thao tác dây/máy (cùng continuity tàu)',
        kind: 'technical_insert',
        includeHuman: true,
      }
    }
    return {
      sceneOrder: scene.sceneOrder,
      environment: isOnWaterAction(blob)
        ? 'Boong tàu / vùng biển sâu'
        : primary.label,
      kind: 'primary',
      includeHuman: !/macro|chỉ dây|khoen/i.test(blob),
    }
  }

  if (technical && primary.id !== 'tackle_bench') {
    const macroPlace =
      primary.id === 'farm'
        ? `${primary.label} — góc macro/quan sát kỹ thuật (cùng ao)`
        : 'Góc macro kỹ thuật (cùng ánh sáng với bối cảnh chính)'
    return {
      sceneOrder: scene.sceneOrder,
      environment: macroPlace,
      kind: noHuman ? 'no_human' : 'technical_insert',
      includeHuman: !noHuman && !/macro|chỉ dây|khoen/i.test(blob),
    }
  }

  return {
    sceneOrder: scene.sceneOrder,
    environment: primary.label,
    kind: noHuman ? 'no_human' : 'primary',
    includeHuman: !noHuman && !/macro|chỉ dây|khoen/i.test(blob),
  }
}

/** Description lệch primary (vd. Ao nuôi + mô tả biển) — dùng preflight & chuẩn hóa plan. */
export function environmentDescriptionConflictsPrimary(
  primaryLabel: string,
  description: string,
): boolean {
  const p = primaryLabel.trim().toLowerCase()
  const d = description.trim().toLowerCase()
  if (!d) return false
  if (p.includes('ao nuôi')) return /biển|boong|tàu|nước mặn|jig|khơi|ngoài khơi|slow jig/.test(d)
  if (/biển|tàu/.test(p)) return /ao nuôi|bàn thiết bị/.test(d) && !/biển|tàu/.test(p)
  if (/bàn thiết bị|bảo dưỡng/.test(p)) return /ao nuôi|biển|boong|tàu/.test(d) && !/bàn|bảo dưỡng|macro/.test(d)
  if (/hồ|ao nước ngọt/.test(p) && !p.includes('ao nuôi')) {
    return /biển|tàu|ao nuôi/.test(d) && !/hồ|ven hồ/.test(d)
  }
  if (/sông|suối/.test(p)) return /biển|tàu|ao nuôi/.test(d)
  return false
}

export function resolveEnvironmentDescription(primaryLabel: string, preferred?: string): string {
  const label = primaryLabel.trim()
  const preset = CANDIDATE_DEFS.find((c) => c.label === label)
  const preferredTrim = preferred?.trim()
  if (preferredTrim && environmentDescriptionConflictsPrimary(label, preferredTrim)) {
    return preset?.description ?? preferredTrim
  }
  return preferredTrim || preset?.description || label
}

export function normalizeEnvironmentPlan(plan: EnvironmentPlan): EnvironmentPlan {
  const description = resolveEnvironmentDescription(plan.primaryEnvironment, plan.environmentDescription)
  if (description === plan.environmentDescription) return plan
  return { ...plan, environmentDescription: description }
}

export function debugEnvironmentPlannerScores(input: EnvironmentPlanInput): EnvironmentPlannerDebug {
  const text = blobOf(input)
  const ranked = scoreCandidates(text).sort((a, b) => b.score - a.score)
  const primary = pickPrimaryCandidate(ranked, text) ?? ranked[0]
  return {
    title: input.title,
    textSample: text.slice(0, 280),
    offshoreFieldHits: countPatternMatches(text, OFFSHORE_FIELD_PATTERNS),
    fieldActionHits: countPatternMatches(text, FIELD_FISHING_ACTION),
    gearBenchHits: countPatternMatches(text, GEAR_WORKBENCH_PATTERNS),
    ranked: ranked.map((c) => ({
      id: c.id,
      label: c.label,
      score: c.score,
      hard: c.hard,
      signals: c.signals ?? [],
    })),
    chosenPrimaryId: primary?.id ?? 'neutral_bench',
  }
}

export function planVisualEnvironment(input: EnvironmentPlanInput): EnvironmentPlan {
  const warnings: string[] = []
  const text = blobOf(input)
  const ranked = scoreCandidates(text).sort((a, b) => b.score - a.score)
  const history = (input.recentPrimaryEnvironments ?? []).filter(Boolean).slice(0, 10)

  let mode: EnvironmentMode = 'AUTO'
  let primary: Candidate | undefined
  let confidence: EnvironmentPlan['confidence'] = 'medium'

  if (input.manual?.primaryEnvironment?.trim()) {
    mode = 'MANUAL'
    const custom = input.manual.primaryEnvironment.trim()
    const manualDesc = resolveEnvironmentDescription(
      custom,
      input.manual.environmentDescription,
    )
    primary = {
      id: 'manual',
      label: custom,
      description: manualDesc,
      score: 99,
      hard: false,
    }
    const contradicts =
      (/biển|mực|ngâm/.test(text) && /hồ nước ngọt|ao/.test(custom)) ||
      (/sông|suối/.test(text) && /biển|tàu/.test(custom))
    if (contradicts) {
      warnings.push('Bối cảnh thủ công có thể lệch nội dung — kiểm tra trước khi tạo lại prompt.')
      confidence = 'low'
    } else confidence = 'high'
  } else if (ranked[0]) {
    primary = pickPrimaryCandidate(ranked, text) ?? ranked[0]
    const repeated = history.filter((h) => h === primary!.label).length
    const alt = ranked.find((c) => c.label !== primary!.label && c.score >= primary!.score - 1 && !primary!.hard)
    if (repeated >= 2 && alt && !primary.hard) {
      warnings.push(`Tránh lặp "${primary.label}" (${repeated} video gần đây) — chuyển sang phương án vẫn hợp nội dung.`)
      primary = alt
    } else if (repeated >= 2 && primary.hard) {
      warnings.push(`Giữ "${primary.label}" vì nội dung yêu cầu môi trường này dù video gần đây cũng dùng.`)
    }
    confidence = primary.hard || primary.score >= 2 ? 'high' : 'medium'
  } else {
    primary = {
      id: 'neutral_bench',
      label: 'Góc thao tác trung tính',
      description: 'Bàn hoặc góc thao tác ngoài trời, không giả định hồ/biển khi kịch bản chưa nêu địa hình nước.',
      score: 0,
      hard: false,
    }
    confidence = 'low'
    warnings.push('Không đủ tín hiệu địa hình — dùng góc thao tác trung tính, không mặc định hồ.')
  }

  const secondary = ranked
    .filter((c) => c.label !== primary!.label)
    .slice(0, 2)
    .map((c) => c.label)

  const scenes = input.scenes ?? []
  const assignments: SceneEnvironmentAssignment[] = scenes.map((scene) => assignSceneEnvironment(primary!, scene))

  if (primary.id === 'sea' && ranked.some((c) => c.id === 'tackle_bench' && c.score >= 2)) {
    secondary.unshift('Bàn thiết bị / bảo dưỡng')
  }

  const environmentDescription = resolveEnvironmentDescription(primary.label, primary.description)

  return normalizeEnvironmentPlan({
    environmentMode: mode,
    primaryEnvironment: primary.label,
    secondaryEnvironments: mode === 'MANUAL' ? [] : [...new Set(secondary)].slice(0, 2),
    environmentDescription,
    environmentReason:
      mode === 'MANUAL'
        ? 'Bạn chọn bối cảnh thủ công.'
        : 'AI đọc tiêu đề và lời thoại từng cảnh để chọn bối cảnh phù hợp.',
    visualContinuityRules: [
      'Giữ nhân vật, trang phục, thiết bị, thời điểm và ánh sáng xuyên suốt video.',
      `Môi trường chính: ${primary.label}. Không chuyển hồ ↔ biển hoặc tàu ↔ sông nếu narration không yêu cầu.`,
      'Cảnh macro/bàn kỹ thuật được phép nhưng cùng tàu/thiết bị và ánh sáng khi bối cảnh chính là biển.',
      'Cảnh không người không được thêm cần thủ.',
    ],
    sceneEnvironmentAssignments: assignments,
    confidence,
    warnings,
  })
}

const PLAN_START = '---ENVIRONMENT_PLAN_V2---'
const PLAN_END = '---END_ENVIRONMENT_PLAN_V2---'

export function embedEnvironmentPlan(introduction: string, plan: EnvironmentPlan): string {
  const stripped = stripEnvironmentPlan(introduction).trim()
  const block = `${PLAN_START}\n${JSON.stringify(plan)}\n${PLAN_END}`
  return stripped ? `${stripped}\n\n${block}` : block
}

export function stripEnvironmentPlan(introduction: string): string {
  const start = introduction.indexOf(PLAN_START)
  if (start < 0) return introduction
  const end = introduction.indexOf(PLAN_END)
  if (end < 0) return introduction.slice(0, start).trim()
  return `${introduction.slice(0, start)}${introduction.slice(end + PLAN_END.length)}`.trim()
}

/** Gợi ý chọn nhanh ở chế độ thủ công (không khóa planner). */
export const ENVIRONMENT_PRIMARY_PRESETS = [
  'Biển / tàu câu ngoài khơi',
  'Bàn thiết bị / bảo dưỡng',
  'Hồ / ao nước ngọt',
  'Sông / suối',
  'Ao nuôi',
  'Bể cá cảnh',
  'Góc thao tác trung tính',
] as const

export function readEnvironmentPlan(introduction: string): EnvironmentPlan | null {
  const start = introduction.indexOf(PLAN_START)
  const end = introduction.indexOf(PLAN_END)
  if (start < 0 || end < 0 || end <= start) return null
  try {
    return JSON.parse(introduction.slice(start + PLAN_START.length, end).trim()) as EnvironmentPlan
  } catch {
    return null
  }
}