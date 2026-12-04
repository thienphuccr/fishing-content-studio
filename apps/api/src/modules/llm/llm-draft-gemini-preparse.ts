/**
 * Chuẩn hóa JSON thô từ Gemini trước Zod — chỉ tại ranh giới model output.
 * Không dùng cho API input công khai.
 */

function normalizeSceneDurationSeconds(value: unknown): unknown {
  if (value === undefined) return undefined
  if (typeof value !== 'number') return value
  if (!Number.isFinite(value) || value <= 0) return value
  if (Number.isInteger(value)) return value
  return Math.round(value)
}

/** Làm tròn durationSeconds thập phân hợp lệ thành int; giữ nguyên giá trị lỗi để Zod từ chối. */
export function normalizeGeminiDraftRawBeforeSchema(raw: unknown): unknown {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return raw
  const draft = raw as Record<string, unknown>
  const scenes = draft.scenes
  if (!Array.isArray(scenes)) return raw

  const nextScenes = scenes.map((scene) => {
    if (!scene || typeof scene !== 'object' || Array.isArray(scene)) return scene
    const row = { ...(scene as Record<string, unknown>) }
    if ('durationSeconds' in row) {
      row.durationSeconds = normalizeSceneDurationSeconds(row.durationSeconds)
    }
    return row
  })

  return { ...draft, scenes: nextScenes }
}