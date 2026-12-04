/**
 * Script Quality Guard V1 — hướng dẫn draft kịch bản (chất lượng nội dung, narration/hình, thời lượng, liên tục).
 * Không thay thế fact-check khoa học độc lập; chỉ giảm lỗi phổ biến trước khi lưu.
 */

export const SCRIPT_QUALITY_GUARD_V1_ACCURACY = `Script Quality Guard V1 — Độ chính xác nội dung:
- Kỹ thuật câu cá: tách kinh nghiệm thực tế, nguyên tắc kỹ thuật và nhận định chưa chắc; không khẳng định tuyệt đối khi phụ thuộc loài, môi trường, setup.
- Dây PE 4 vs 8 sợi: số bó bện ≠ đường kính; so sánh khi cùng cỡ (lb/mm), chất lượng, lớp phủ; dùng “thường/có thể/phụ thuộc”; không “PE 4 luôn mài mòn tốt hơn” hay “PE 8 luôn ném xa hơn”; không mô phỏng thử nghiệm đo đạc thật.
- Sinh học cá: thuật ngữ đúng nhưng diễn giải đơn giản; không bịa giải phẫu, cơ chế hoặc quan hệ nhân quả thiếu căn cứ.
- Không tự tuyên bố đã kiểm chứng/xác minh nguồn nếu narration không mô tả bước quan sát thực tế.
- Khi không chắc: dùng “thường”, “có thể”, “một giải thích phổ biến” hoặc bỏ chi tiết chưa xác minh.
- Câu ngâm biển sâu: tránh «dòng nước ngầm» — dùng «dòng chảy tầng sâu/dưới nước»; không khẳng định dòng luôn đẩy chì.
- Thu dây từ độ sâu: quay tay đều, giữ căng dây — không gán sai «chống xoắn trục chính» cho máy câu.
- Máy đứng = spinning reel (fixed spool); máy ngang = conventional/overhead/baitcasting — không đồng nghĩa.
- Giữ một loại máy khớp VISUAL_BIBLE và imagePromptEn (EN đúng loại).
- Ao nuôi/nước ao: không khẳng định tuyệt đối phân tầng oxy, “cá luôn ở tầng X” hay thiếu dư oxy mà không nêu điều kiện quan sát/thời tiết/mật độ.
- Oxy hòa tan (DO) ≠ đục/vàng nước/hạt lơ lửng: không khẳng định thiếu oxy chỉ từ màu đục hay hạt; không gán nguyên nhân cá chết/bơi lơ khi chỉ có dấu hiệu, chưa mô tả đo/kiểm — dùng “có thể”, “một khả năng” hoặc bỏ kết luận.
- Hồ cá/bể nuôi: bọt lâu tan chỉ là một dấu hiệu — không khẳng định chắc «lọc quá tải» hay «hữu cơ dư thừa» nếu chưa nêu đo/kiểm (NO₂/NO₃, lọc, thức ăn thừa); dùng «có thể», «thường cần kiểm tra thêm».
- Phân biệt nguyên nhân trực tiếp và gián tiếp (độc hóa, vi sinh, stress) — dấu hiệu bề mặt không «trực tiếp» gây chết/suy nếu chưa nêu chu trình.
- Bảo dưỡng thiết bị/lọc: narration và sceneVisual cùng thao tác thật; lọc sinh học thường rửa bằng nước bể, không xả nước vòi/chlorine trừ khi nêu an toàn.
- Hướng dẫn kỹ thuật: mỗi bước phải khớp thiết bị và hành động trong sceneVisual; không đưa mẹo không liên quan narration cảnh đó.`

export const SCRIPT_QUALITY_GUARD_V1_SCENE_ALIGNMENT = `Script Quality Guard V1 — Narration ↔ hình ảnh (mỗi cảnh):
- Một ý chính/cảnh; screenText ngắn, bám ý narration (không lệch chủ đề).
- sceneVisual minh họa trực tiếp narration; imagePromptEn khớp sceneVisual (cùng chủ thể, hành động, bối cảnh).
- Bảo dưỡng bể (thay nước, vệ sinh lọc): sceneVisual/imagePromptEn phải thấy thao tác — không chỉ «bể sạch»/pristine.
- Ví dụ: narration về tế bào thụ cảm/đường bên — không thay bằng lỗ vảy phóng đại hoặc áp lực ép qua vảy.
- Cơ chế/giải phẫu không chụp trực tiếp: ưu tiên scientific 3D illustration, cutaway, cross-section — ghi rõ là minh họa, không giả vờ ảnh hiển vi thật.
- Chủ đề chỉ cá/sinh học/địa hình: không thêm cần thủ trừ khi narration yêu cầu.
- Equipment (sceneVisual) ≠ Camera: không liệt kê máy quay, lens, flycam trong Equipment.`

export const SCRIPT_QUALITY_GUARD_V1_DURATION = `Script Quality Guard V1 — Thời lượng (ước tính):
- durationSeconds theo độ dài narration tiếng Việt — không mặc định mọi cảnh 4–6 giây.
- Narration dài → rút lời trước khi kéo duration; không kéo video chỉ để đạt mục tiêu giây.
- durationSeconds là ước lượng bản nháp; thời lượng đọc chính xác chỉ sau TTS thật.`

export const SCRIPT_QUALITY_GUARD_V1_PRE_SUBMIT = `Script Quality Guard V1 — Tự rà trước khi trả JSON (một lượt trong đầu, không in checklist):
- Kiểm chứng kiến thức: mỗi nhận định vật lý/sinh học/kỹ thuật — đúng chiều tăng/giảm, đúng cơ chế, phân biệt nhân quả trực tiếp/gián tiếp; thao tác thực hành khớp thiết bị và an toàn.
- Bỏ/sửa câu sai cơ chế (ví dụ chất hữu cơ/hoạt chất làm đục nước thường làm giảm sức căng bề mặt, không phải tăng).
- Rà thuật ngữ chuyên môn: bỏ/sửa khẳng định tuyệt đối thiếu căn cứ; không suy nhân quả khi chỉ có tương quan.
- narration ≠ screenText: narration cho TTS; screenText ngắn trên ảnh — không copy narration vào screenText.
- Đồng nhất title, hook, narration, screenText, sceneVisual và imagePromptEn từng cảnh — không mâu thuẫn thiết bị/bối cảnh/hành động.
- Phân biệt minh họa khoa học (scientific illustration, cutaway) với ảnh chụp thực tế trong sceneVisual/imagePromptEn.
- Caption không lặp hook; hashtag chỉ trong mảng hashtags, đúng lĩnh vực chủ đề.`

export const SCRIPT_QUALITY_GUARD_V1_CONTINUITY = `Script Quality Guard V1 — Liên tục kịch bản:
- Trình tự cảnh giải thích hợp lý; không lặp cùng ý nhiều cảnh.
- Giữ môi trường/thiết bị nhất quán sharedVisualContext; không đổi hồ→biển vô lý.
- Phân biệt ảnh document thật vs minh họa khoa học trong sceneVisual/imagePromptEn.`

export function draftScriptQualityGuardV1Guidance(): string {
  return `${SCRIPT_QUALITY_GUARD_V1_ACCURACY}
${SCRIPT_QUALITY_GUARD_V1_SCENE_ALIGNMENT}
${SCRIPT_QUALITY_GUARD_V1_DURATION}
${SCRIPT_QUALITY_GUARD_V1_CONTINUITY}
${SCRIPT_QUALITY_GUARD_V1_PRE_SUBMIT}`
}

const AQUARIUM_HEDGE =
  /có thể|thường|một (dấu hiệu|khả năng)|đôi khi|nhiều khi|gợi ý|phổ biến|nên kiểm tra|cần (đo|kiểm)|kiểm tra thêm/i

const FOAM_SIGNAL = /bọt (lâu tan|không tan|bám)|foam (persists|lingers|stays)/i

const FILTER_ORGANIC_DIAGNOSIS =
  /(lọc quá tải|quá tải (bộ )?lọc|hữu cơ.{0,28}(dư|thừa)|dư thừa.{0,24}hữu cơ|chất.{0,32}dư thừa|nặng tải|lọc.{0,24}chưa xử lý|chưa xử lý kịp|organic (overload|buildup)|filter overload)/i

const MEASURE_EVIDENCE = /(đo|kiểm tra|test kit|NO₂|NO₃|ammonia|máy đo|mẫu nước|đồng hồ|ppm)/i

const OBSERVATION_MARKERS =
  /(dấu hiệu|biểu hiện|quan sát|thấy|bọt|nước đục|màu nước|cá nổi|mùi|bong bóng|foam|turbid)/i

const PROBLEM_MECHANISM =
  /(dư thừa|quá tải|thiếu oxy|thiếu ôxy|nhiễm|độc|chết cá|hỏng lọc|lọc.{0,20}(không|chưa).{0,14}(xử lý|đủ|kịp)|nặng tải|hữu cơ)/i

const DEFINITE_FRAMING = /(đây là|đó là|chính là|tức là|nghĩa là)/i

type NarrationSceneSlice = { sceneOrder: number; narration: string; screenText: string }

const SURE_CAUSAL = /(chính là|đó là|chắc chắn|chắn chắn|nhất định|tức là|do đó|vì vậy)/i

/** Kết luận lọc/hữu cơ chắc chắn chỉ từ bọt (hoặc thiếu hedge khi gắn bọt với chẩn đoán). */
export function aquariumFoamDiagnosisError(text: string, context = 'Nội dung'): string | null {
  const t = text.trim()
  if (t.length < 8) return null

  const hasMeasure = MEASURE_EVIDENCE.test(t)
  const hedged = AQUARIUM_HEDGE.test(t)
  const diagnosis = FILTER_ORGANIC_DIAGNOSIS.test(t)

  if (FOAM_SIGNAL.test(t) && diagnosis && !hasMeasure && (!hedged || SURE_CAUSAL.test(t))) {
    return `${context}: không khẳng định chắc lọc quá tải/hữu cơ dư chỉ từ bọt — dùng «có thể» và gợi ý kiểm tra (lọc, thức ăn, NO₂/NO₃).`
  }

  if (diagnosis && !hedged && !hasMeasure && /(chắc chắn|chắn chắn|nhất định|tuyệt đối|100%)/i.test(t)) {
    return `${context}: không khẳng định chắc lọc quá tải/hữu cơ dư khi chưa nêu đo/kiểm — dùng «có thể»/«thường».`
  }

  if (diagnosis && SURE_CAUSAL.test(t) && !hedged && !hasMeasure) {
    return `${context}: tránh kết luận nhân quả chắc về lọc/hữu cơ khi chưa nêu bước đo/kiểm.`
  }

  return null
}

/** Chuỗi nhiều cảnh: dấu hiệu → kết luận/nguyên nhân khi thiếu hedge hoặc đo/kiểm. */
export function crossSceneCausalDiagnosisWarnings(
  scenes: NarrationSceneSlice[],
): Array<{ sceneOrder?: number; message: string }> {
  if (scenes.length < 2) return []
  const ordered = [...scenes].sort((a, b) => a.sceneOrder - b.sceneOrder)
  const parts = ordered.map((s) => `${s.narration} ${s.screenText}`.trim())
  const full = parts.join(' ')
  const hasEvidence = MEASURE_EVIDENCE.test(full)
  const globalHedge = AQUARIUM_HEDGE.test(full)
  const out: Array<{ sceneOrder?: number; message: string }> = []

  for (let i = 0; i < ordered.length; i++) {
    const t = parts[i]!
    const scene = ordered[i]!
    if (DEFINITE_FRAMING.test(t) && PROBLEM_MECHANISM.test(t) && !AQUARIUM_HEDGE.test(t) && !MEASURE_EVIDENCE.test(t)) {
      out.push({
        sceneOrder: scene.sceneOrder,
        message:
          'Khẳng định nhân quả/chẩn đoán chắc trong cảnh — dùng «có thể» hoặc nêu bước đo/kiểm; đọc kết hợp các cảnh liền kề.',
      })
    }
  }

  const mid = Math.ceil(ordered.length / 2)
  const early = parts.slice(0, mid).join(' ')
  const late = parts.slice(mid).join(' ')
  if (OBSERVATION_MARKERS.test(early) && PROBLEM_MECHANISM.test(late) && !hasEvidence && !globalHedge) {
    const dup = out.some((x) => !x.sceneOrder)
    if (!dup) {
      out.push({
        message:
          'Các cảnh đầu chủ yếu dấu hiệu/quan sát, cảnh sau gợi kết luận nguyên nhân — thêm hedge hoặc căn cứ đo/kiểm.',
      })
    }
  }

  if (OBSERVATION_MARKERS.test(full) && !hasEvidence && !globalHedge) {
    const flagged = new Set(out.map((x) => x.sceneOrder).filter((n): n is number => n != null))
    for (const scene of ordered) {
      const i = ordered.indexOf(scene)
      const t = parts[i]!
      if (!PROBLEM_MECHANISM.test(t) || AQUARIUM_HEDGE.test(t)) continue
      if (flagged.has(scene.sceneOrder)) continue
      out.push({
        sceneOrder: scene.sceneOrder,
        message:
          'Kịch bản nối dấu hiệu và cơ chế/nguyên nhân nhưng chưa có căn cứ đo/kiểm trong toàn video.',
      })
      if (out.length >= 4) break
    }
  }

  return out.slice(0, 4)
}

/** screenText đong/lượng thức ăn khớp narration điều chỉnh cho ăn — không coi lệch. */
export function screenTextFeedingDomainAligned(screenText: string, narration: string): boolean {
  const st = screenText.trim().toLowerCase()
  const na = narration.trim().toLowerCase()
  if (!st || !na) return false
  const feed = /thức ăn|cho ăn|mồi|feed(ing)?/
  if (!feed.test(st) && !feed.test(na)) return false
  const blob = `${st} ${na}`
  const measure = /đong|đo lường|lượng|khẩu phần|điều chỉnh|cân|measure|scoop|portion|giảm|tăng/
  if (!measure.test(blob)) return false
  if (feed.test(st) && feed.test(na)) return true
  if (/(đong|khẩu phần|đo lường)/i.test(screenText) && feed.test(na)) return true
  return false
}

const MAINTENANCE_SPOKEN =
  /(thay nước|vệ sinh lọc|làm sạch lọc|rửa lọc|vệ sinh vật liệu lọc|rửa (bông|đầu) lọc|clean(?:ing)? (the )?filter|filter media|water change|siphon|hút (nước|chất bẩn)|gravel vacuum|bảo dưỡng (lọc|bơm|máy))/i

const MAINTENANCE_VISUAL =
  /(thay nước|vệ sinh|rửa lọc|rinse filter|cleaning filter|water change|siphon|gravel vacuum|draining|scrubbing filter|wringing sponge|thao tác bảo dưỡng|bucket.{0,20}tank water)/i

const PASSIVE_CLEAN_TANK =
  /(bể sạch|clean tank|pristine aquarium|crystal clear (tank|water)|spotless aquarium|empty (of )?people|không (có )?người)/i

/** Narration/screenText bảo dưỡng nhưng visual chỉ bể đẹp/tĩnh. */
export function narrationVisualMaintenanceMismatch(
  narration: string,
  screenText: string,
  visualDescription: string,
  imagePromptEn: string,
): string | null {
  const spoken = `${narration} ${screenText}`
  if (!MAINTENANCE_SPOKEN.test(spoken)) return null
  const vis = `${visualDescription} ${imagePromptEn}`.toLowerCase()
  if (MAINTENANCE_VISUAL.test(vis)) return null
  if (
    PASSIVE_CLEAN_TANK.test(vis) ||
    /\b(beautiful|gleaming|pristine|serene)\b.{0,50}\b(tank|aquarium|bể)\b/i.test(vis)
  ) {
    return 'Narration/screenText yêu cầu thao tác bảo dưỡng (thay nước, vệ sinh lọc) nhưng sceneVisual/imagePromptEn chỉ mô tả bể sạch/tĩnh — cần hành động bảo dưỡng.'
  }
  return null
}

/** Dấu hiệu vs cơ chế — tránh mô tả nhân quả/vật lý sai hoặc quá trực tiếp. */
export function mechanismCausalAccuracyError(text: string, context = 'Nội dung'): string | null {
  const t = text.trim()
  if (t.length < 10) return null
  const hedged = AQUARIUM_HEDGE.test(t)

  if (
    !hedged &&
    /(bọt|đục|mùi|màu nước|vẩy đục).{0,40}(trực tiếp|ngay lập tức).{0,40}(gây|làm|khiến).{0,40}(chết|ốm|stress|suy)/i.test(
      t,
    )
  ) {
    return `${context}: dấu hiệu bề mặt thường tác động gián tiếp — nêu chu trình (độc hóa, vi sinh, stress) hoặc «có thể».`
  }

  if (
    !hedged &&
    /(gây ra|dẫn đến|khiến).{0,30}(chết cá|cá chết|stress nặng)/i.test(t) &&
    OBSERVATION_MARKERS.test(t) &&
    !/(ammonia|NH₃|NO₂|vi sinh|oxy hòa tan|độc|chu trình|nitrif)/i.test(t)
  ) {
    return `${context}: tránh gán dấu hiệu quan sát trực tiếp gây hại — phân tách nguyên nhân trực tiếp/gián tiếp.`
  }

  if (/oxy hòa tan.{0,50}(nặng hơn|chìm).{0,40}(nước đục|bùn|cặn)/i.test(t) && !hedged) {
    return `${context}: đục/cặn không đồng nghĩa oxy hòa tan «nặng chìm» theo cách mô tả — chỉnh diễn giải vật lý.`
  }

  if (/lọc.{0,35}(loại bỏ|hút).{0,25}(100\s*%|toàn bộ|hết).{0,25}(độc|ammonia|chất thải)/i.test(t) && !hedged) {
    return `${context}: lọc không loại bỏ tuyệt đối mọi chất — tránh khẳng định 100% nếu chưa có căn cứ.`
  }

  return null
}

/** Bảo dưỡng lọc/thiết bị — thao tác & an toàn (ví dụ media sinh học + nước bể). */
export function equipmentMaintenanceProtocolError(
  narration: string,
  screenText: string,
  visualDescription: string,
  imagePromptEn: string,
): string | null {
  const spoken = `${narration} ${screenText}`
  const vis = `${visualDescription} ${imagePromptEn}`
  const bioMedia =
    /(lọc sinh học|bio(-|\s)?filter|vật liệu lọc|filter media|bông lọc|ceramic|sponge filter)/i.test(
      spoken + vis,
    )
  const cleaning = /(rửa|vệ sinh|làm sạch|giặt|wash|rinse|clean)/i.test(spoken)
  if (!bioMedia || !cleaning) return null

  const tapWater = /(nước vòi|nước máy|tap water|vòi sen|hose water|vòi lạnh trực tiếp|tap rinse)/i.test(
    vis + spoken,
  )
  const tankWater = /(nước (trong )?bể|nước lấy từ bể|tank water|aquarium water|xô nước bể)/i.test(vis + spoken)
  if (tapWater && !tankWater && !/(clo|chlorine|khử clo|dechlor)/i.test(spoken)) {
    return 'Vệ sinh vật liệu lọc sinh học: tránh xả nước vòi trực tiếp — thường dùng nước bể; narration/sceneVisual cần thể hiện thao tác và an toàn.'
  }
  if (!MAINTENANCE_VISUAL.test(vis.toLowerCase()) && !/(bucket|xô|rinse|scrub|thao tác)/i.test(vis)) {
    return 'Bảo dưỡng lọc — sceneVisual/imagePromptEn cần thấy thao tác rửa/xử lý media, không chỉ thiết bị tĩnh.'
  }
  return null
}