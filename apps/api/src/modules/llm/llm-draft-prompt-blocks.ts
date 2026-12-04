import { type ContentPillar, isContentPillar } from '@fcs/shared'
import type { DraftSceneConstraints } from './llm-draft-plan'

export function resolveDraftPromptPillar(input: {
  pillar?: string
  ideaContext?: { pillar?: string }
}): ContentPillar | undefined {
  const raw = input.pillar?.trim() || input.ideaContext?.pillar?.trim()
  if (raw && isContentPillar(raw)) return raw
  return undefined
}

/** Độ chính xác — user prompt (bổ sung system, không lặp rule TikTok/JSON). */
export const DRAFT_EPISTEMIC_GUIDANCE = `- Độ chính xác: không bịa số liệu, tên loài cụ thể, thông số kỹ thuật hoặc cơ chế khoa học chưa chắc.
- Mỗi cảnh tách: điều quan sát được → giả thuyết/khả năng (có điều kiện) → bước kiểm tra thực tế nếu có.
- Chưa chắc: nói ngắn gọn có điều kiện, hoặc bỏ chi tiết chưa xác minh — đừng thêm số/ tên để “cho hay”.
- Không lạm dụng “có thể” xếp chồng để che nội dung thiếu căn cứ; cũng không khẳng định chắc như đã kiểm chứng khi chưa nêu bước quan sát/đo/đối chiếu trong narration.
- Trước khi trả JSON: tự kiểm tra từng nhận định — chiều tác động (tăng/giảm) đúng, cơ chế vật lý/sinh học đúng, nhân quả và kỹ thuật thực hành khớp narration↔sceneVisual; sửa câu sai hướng (ví dụ hữu cơ trong nước đục thường giảm sức căng bề mặt, không tăng).`

export const DRAFT_FINAL_JSON_SELF_CHECK = `- Trước khi trả JSON — một lượt tự kiểm (không in checklist ra ngoài):
  • Kiến thức: kiểm chứng chiều tăng/giảm, cơ chế, trực tiếp/gián tiếp, thao tác & an toàn.
  • Đồng nhất title, hook, narration, screenText, sceneVisual, imagePromptEn; narration không phải chữ overlay.`

const PILLAR_TECHNICAL: Record<ContentPillar, string> = {
  FISHING: `- Trọng tâm pillar FISHING — kỹ thuật & tình huống câu (điểm thả, mồi, nhịp, quan sát nước/thời tiết). Thuật ngữ đúng bối cảnh hồ/ao/sông/kênh/biển.
- Khi bàn dây/máy/mồi: mono / fluoro / PE; line twist, memory, wind knot; máy đứng vs ngang; swivel (khóa xoay) ≠ snap (khóa móc); không “khóa linh hoạt”; mẹo xả xoắn phải nêu giới hạn.
- Dấu hiệu ≠ kết luận chắc; hai việc cùng lúc không đủ suy nhân quả.`,
  FISHING_GEAR: `- Trọng tâm pillar FISHING_GEAR — đồ câu, bảo quản, sửa, so sánh trung lập; không bịa thông số nhà sản xuất.
- Dây & máy: mono / fluoro / PE; line twist vs memory vs wind knot; máy đứng vs ngang; swivel ≠ snap; không “khóa linh hoạt”; mẹo xả xoắn có giới hạn (thả dây chùng không đảm bảo hết twist).
- Không kéo sang chẩn đoán bệnh cá hoặc mẹo nuôi ao trừ khi đúng chủ đề đồ liên quan.`,
  FISH_CARE: `- Trọng tâm pillar FISH_CARE — cá cảnh / hồ kính: chất lượng nước, lọc, oxy, thay nước, hành vi, ánh sáng, cho ăn. KHÔNG đưa máy câu, mồi câu, ném/lưới trừ khi chủ đề user yêu cầu rõ.
- Dấu hiệu hành vi/màu sắc ≠ chẩn đoán bệnh chắc — gợi bước quan sát, tách biệt cá (nếu phù hợp), kiểm tra nước trước khi kết luận.
- An toàn điện/hóa chất khi xử lý nước; không bịa ppm/°C cụ thể nếu không nêu nguồn đo.`,
  FISH_FARMING: `- Trọng tâm pillar FISH_FARMING — ao nuôi, vận hành, mưa/bão, oxy, cho ăn, mật độ, thoát nước, an toàn lao động bờ ao.
- Mô tả hình bám bờ ao/mặt nước ao — không đặt primary bàn thiết bị khi cả video là ao nuôi.
- Phân tầng oxy/thiếu oxy: dấu hiệu ≠ kết luận chắc; không “luôn/sẽ/tuyệt đối” — nêu điều kiện (mật độ, thời tiết, sục khí).
- Không bịa năng suất/giá thị trường; không thuật ngữ câu thể thao (fluoro, lure) trừ khi chủ đề là ao vừa câu vừa nuôi và user nêu rõ.
- Dấu hiệu mặt nước/cá nổi ≠ chẩn đoán chắc — mô tả điều kiện môi trường và bước kiểm tra.`,
  FISH_DISCOVERY: `- Trọng tâm pillar FISH_DISCOVERY — sinh vật biển, sinh học cá, thực vật thủy sinh, hệ sinh thái, thiên nhiên nước ngọt/mặn; giải trí có kiến thức.
- KHÔNG dùng thuật ngữ đồ câu (mono, PE, swivel, máy đứng) nếu video không về kỹ thuật câu; không biển/sông thành “mẹo câu” khi chủ đề là loài/hành vi/sinh thái.
- Không khẳng định hiếm/sốc; không bịa địa danh/kỷ lục; loài không chắc thì mô tả nhận dạng chung + gợi đối chiếu thực địa/ảnh chuẩn thay vì đặt tên latin bịa.
- Cơ chế sinh học phức tạp: tránh “chắc chắn”, “luôn”, “duy nhất”, “100%” — ưu tiên “thường”, “một giải thích phổ biến”, “quan sát cho thấy có thể”; nêu điều kiện/phiên bản loài khi cần.`,
}

const PILLAR_IMAGE_ENV: Record<ContentPillar, string> = {
  FISHING:
    'realistic Vietnamese fishing environment matching narration — river, canal, pond, or coast only when the topic needs that water; do not default every video to a freshwater lake',
  FISHING_GEAR:
    'realistic Vietnamese angler hands and tackle — rod, reel, line, lure, maintenance bench or bank setup matching narration',
  FISH_CARE:
    'realistic home or shop aquarium — glass tank, water surface, filter, lighting, fish behavior matching narration (not a fishing cast scene unless narration is about that)',
  FISH_FARMING:
    'realistic Vietnamese fish farm or pond edge — aerator, feeding, pond water, farm tools matching narration',
  FISH_DISCOVERY:
    'realistic nature documentary scene — coastal reef, mangrove, river ecology, underwater or shoreline wildlife, aquatic plants matching narration (not default fishing cast unless narration is fishing)',
}

const PILLAR_VOICE_LINE: Record<ContentPillar, string> = {
  FISHING: 'Giọng cần thủ có kinh nghiệm — ngắn gọn, có nhịp, KHÔNG văn thuyết minh AI.',
  FISHING_GEAR: 'Giọng người hay chỉnh đồ câu — thực tế, cụ thể, KHÔNG văn thuyết minh AI.',
  FISH_CARE: 'Giọng người chơi bể/hồ kính — ngắn gọn, có nhịp, KHÔNG văn thuyết minh AI.',
  FISH_FARMING: 'Giọng người vận hành ao/hồ nuôi — ngắn gọn, có nhịp, KHÔNG văn thuyết minh AI.',
  FISH_DISCOVERY:
    'Giọng người thích khám phá thiên nhiên và sinh vật nước — tò mò, có kiến thức, KHÔNG văn thuyết minh AI.',
}

const DEFAULT_TECHNICAL = `- Bám pillar/chủ đề user — không lẫn sang đồ câu hay nuôi ao nếu không liên quan.
- Dấu hiệu ≠ chẩn đoán chắc; không bịa thông số/thử nghiệm.`

const DEFAULT_IMAGE_ENV =
  'photorealistic scene in Vietnam matching narration and pillar (fishing, aquarium, farm pond, or natural water habitat — pick what fits the topic, not always a fishing rod)'

export function draftPillarTechnicalGuidance(pillar?: ContentPillar): string {
  if (pillar) return PILLAR_TECHNICAL[pillar]
  return DEFAULT_TECHNICAL
}

export function draftPillarImageEnvironmentPhrase(pillar?: ContentPillar): string {
  if (pillar) return PILLAR_IMAGE_ENV[pillar]
  return DEFAULT_IMAGE_ENV
}

export function draftPillarVoiceLine(pillar?: ContentPillar): string {
  if (pillar) return PILLAR_VOICE_LINE[pillar]
  return 'Giọng người chia sẻ kinh nghiệm Fishing Lab — ngắn gọn, có nhịp, KHÔNG văn thuyết minh AI.'
}

export function draftSceneCountConstraintBlock(constraints: DraftSceneConstraints): string {
  const { minScenes, maxScenes, targetSceneCount, durationMode, targetDurationSec } = constraints
  const range = `${minScenes}–${maxScenes}`
  if (durationMode === 'auto') {
    return `- BẮT BUỘC: mảng "scenes" trong JSON phải có đúng từ ${minScenes} đến ${maxScenes} phần tử — thiếu hoặc thừa sẽ bị từ chối.
- Chọn số cảnh trong dải ${range} theo độ phức tạp chủ đề; mỗi cảnh một ý mới.`
  }
  return `- BẮT BUỘC: mảng "scenes" trong JSON phải có từ ${minScenes} đến ${maxScenes} phần tử (video mục tiêu ~${targetDurationSec}s) — thiếu hoặc thừa sẽ bị từ chối.
- Mục tiêu ~${targetSceneCount} cảnh khi cần đủ beat tách biệt; không được trả ${minScenes - 1} cảnh hay ít hơn.
- Số cảnh hợp lệ và ngân sách narration **cùng mức ưu tiên** — không kéo dài narration để lấp đủ số cảnh; mỗi cảnh một ý gọn.`
}

export function draftDurationBackendNote(): string {
  return `- durationSeconds: backend TỰ TÍNH từ độ dài narration (~11 ký tự/giây TTS) — có thể bỏ qua, để 0 hoặc gợi ý thô; KHÔNG chia thời lượng giả để khớp tổng giây mục tiêu.
- durationSeconds must be a positive integer, never a decimal.
- Ưu tiên câu ngắn đủ ý trong ngân sách ký tự; nhịp đọc tự nhiên; không nhồi filler; không đoạn văn dài mỗi cảnh.
- Validator backend KHÔNG bắt khớp từng giây theo ngân sách ký tự — chỉ giới hạn render (timeline tổng, tối đa/cảnh).`
}

export function draftHookNarrationGuidance(hookChars: number): string {
  return `- Hook (metadata) 2–3 giây đầu: ≤ ${hookChars} ký tự — viết CÂU NGẮN TRỌN VẸN ngay từ đầu (không cắt giữa chừng narration dài); tò mò, vào thẳng tình huống; không spoil hết câu trả lời.
- narration cảnh 1: cùng tình huống hook, **1 câu ngắn** trong ngân sách cảnh 1 — không mở đầu sáo rỗng (“trong video…”, “chào…”).
- Mỗi cảnh MỘT mục đích và thông tin MỚI; không lặp ý narration.`
}