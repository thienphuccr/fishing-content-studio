import { formatVisualBibleCopyBlock, parseVisualBibleFromIntroduction, buildCharacterLockCopyBlock, resolveCharacterProfileLock } from './character-profile-v2'
import { readEnvironmentPlan, stripEnvironmentPlan } from './environment-planner-v2'
import { stripProductionLock } from './production-lock'
import type { ProductionPreflightReport, ProductionQaScriptInput } from './production-qa-preflight'
import { formatSceneContractForPack } from './scene-image-contract'
import {
  formatEpisodeLabel,
  productionCoverDisplayTitle,
  productionLogoNote,
  productionSceneBrandingNote,
  resolveContentBrand,
} from './content-brand'
import { PRODUCTION_COVER_ASPECT_NOTE } from './production-cover-layout'
import { visualConsistencyV2CoverCopy, VISUAL_CONSISTENCY_V2_SCENE_DRAFT } from './visual-consistency-v2'
import {
  buildProductionReferenceManifest,
  formatProductionReferencePackBlock,
} from './production-reference-pack'

/** @deprecated dùng productionLogoNote(episode) */
export const PRODUCTION_LOGO_NOTE = productionLogoNote(null)

export const PRODUCTION_CHATGPT_SCENE_DATA_GUIDE = `=== CHATGPT — KHỐI DỮ LIỆU ẢNH ===
- Mỗi file có một khối: KHỐI COVER (cover.png) hoặc KHỐI CẢNH NN (scene_NN.png).
- «Tạo cover» / «Tạo ảnh N» → chỉ đọc đúng khối đó; không trộn cảnh khác.
- screenText / tiêu đề bìa = chữ tiếng Việt trên overlay (cảnh: số + screenText; cover: logo + tiêu đề).
- narration = khóa kiến thức để hiểu nội dung — KHÔNG in lên ảnh, KHÔNG đổi thành chữ ảnh.
- imagePromptEn = mô tả nền/chủ thể EN — không thay screenText; pack đã bỏ «no text/watermark» Flux (overlay số/screenText cảnh; cover có logo).`

export const PRODUCTION_CHATGPT_PER_SCENE_COMMANDS = `=== CHATGPT — TẠO ẢNH TỪNG CẢNH (ổn định trong chat) ===
TUÂN THỦ KỊCH BẢN:
- Production Pack + các KHỐI dưới đây là nguồn duy nhất (không chat cũ).
- «Tạo cover» → khối COVER; «Tạo ảnh N» / «cảnh N» → khối CẢNH NN tương ứng + hướng dẫn thẩm mỹ chung.
- Không viết lại tiêu đề, không thêm narration lên ảnh, không đổi kiến thức, không lấy nội dung cảnh khác.
- Mâu thuẫn nghiêm trọng: báo trước khi tạo — không tự sửa kịch bản.

KIỂM TRA TRƯỚC MỖI LẦN TẠO:
- Tự đối chiếu số cảnh, screenText/cover title, chủ thể minh họa, 9:16 với khối gốc. Cover: kiểm tra logo; cảnh: không logo.
- Không thêm thông số, nhãn hay đoạn chữ ngoài khối.

CÁCH THỰC HIỆN:
- Nhận lệnh tạo ảnh → thực hiện ngay, đúng một file; không giải thích dài, không hỏi lại dữ liệu đã khóa.
- Chỉ ảnh được yêu cầu; sửa một ảnh không đổi nội dung các ảnh khác.
- «Tiếp tục» → file/cảnh kế tiếp chưa xong (sau batch hoặc giới hạn lượt — xem TẠO TOÀN BỘ ẢNH).`

export const PRODUCTION_CHATGPT_IMAGE_VISUAL_STANDARDS = `=== CHATGPT — QUY CHUẨN HÌNH ẢNH (PNG 9:16) ===
Ảnh tham chiếu (nếu đính kèm) chỉ định hướng thẩm mỹ — không sao chép bố cục máy móc.

BẮT BUỘC:
- Tỷ lệ 9:16.
- cover.png (TikTok / Reels / Shorts): logo + tiêu đề trong vùng an toàn 25–75% chiều cao — xem KHỐI COVER; không vẽ lại logo; đúng tiêu đề pack; không đánh số cảnh.
- Ảnh cảnh: không logo; đúng số (01, 02…) và screenText; số không lặp trong screenText.

THIẾT KẾ (linh hoạt):
- Ưu tiên đẹp, chân thực, chuyên nghiệp, thu hút người xem TikTok.
- Số + tiêu đề hài hòa một cụm; chữ trắng/vàng nổi bật — tránh badge số tách rời.
- Tự do bố cục, cỡ chữ, khung, góc máy, ánh sáng miễn dễ đọc, không che chủ thể.
- Đồng nhất phong cách trong cùng video; tránh lặp hình, thiết bị, góc nhìn không cần thiết giữa các cảnh.
- Environment/Visual Bible nhất quán; không thêm thiết bị ngoài contract. Lệch Visual Consistency V2 → ưu tiên BẮT BUỘC + scene contract.`

export const PRODUCTION_CHATGPT_SEQUENTIAL_IMAGE_WORKFLOW = `=== CHATGPT — TẠO TOÀN BỘ ẢNH (chỉ khi user yêu cầu rõ) ===
- Mỗi bước = một khối + TẠO ẢNH TỪNG CẢNH; lần lượt cover → scene_01 …
- Một PNG / bước; không collage; «Tiếp tục» → khối thiếu tiếp theo.`

export const PRODUCTION_CHATGPT_WORKFLOW = `=== CHATGPT — WORKFLOW (đọc trước khi tạo) ===
1. Đọc toàn bộ Production Pack; đính kèm logo chỉ khi tạo cover.png.
2. Một lượt sinh = một PNG 9:16 (không collage).
3. Lệnh từng ảnh: mục TẠO ẢNH TỪNG CẢNH; batch: mục TẠO TOÀN BỘ ẢNH.
4. Không đổi nội dung đã khóa; không ép làm lại chỉ vì khác biệt thẩm mỹ nếu contract đúng.
5. Studio Image QA là hỗ trợ — ưu tiên đúng lần đầu.`

/** @deprecated dùng PRODUCTION_GLOBAL_RULES + PRODUCTION_CHATGPT_WORKFLOW */
export const PRODUCTION_AI_IMAGE_INSTRUCTIONS = `=== QUY TẮC CHUNG (mọi ảnh) ===
- Nguồn chuẩn: pack này — không lịch sử chat cũ.
- Khung 9:16; mỗi lượt sinh = một file PNG độc lập.
- Không thêm spec, chữ, thiết bị ngoài contract.
- Logo gốc chỉ cover — không vẽ lại; ảnh cảnh không logo.`

export const PRODUCTION_SNAPSHOT_SOURCE_RULES = `=== SNAPSHOT & NGUỒN SẢN XUẤT (sau khóa) ===
- Production Lock + snapshot hash = nguồn dữ liệu duy nhất; pack, scene contract và render phải khớp snapshot.
- Sửa cảnh/kịch bản sau khóa → drift: báo snapshot không đồng bộ; không render/xuất chính thức; không tự khóa lại — user khóa lại sau khi sửa.`

export const PRODUCTION_CONTENT_ANTI_DRIFT_RULES = `=== CHỐNG LỆCH KỊCH BẢN → ẢNH (mọi AI tạo ảnh) ===
BẮT BUỘC:
- Chỉ tạo theo đúng KHỐI yêu cầu (COVER hoặc KHỐI CẢNH N).
- Không sửa/viết lại/rút gọn/bổ sung nội dung đã khóa.
- Chữ trên ảnh: chỉ screenText hoặc tiêu đề cover — narration chỉ TTS, KHÔNG in lên ảnh.
- Không thêm thông số, kiến thức, chú thích, thiết bị ngoài contract/khối.
- Mâu thuẫn nghiêm trọng: báo trước khi tạo — không âm thầm sửa.

ĐƯỢC PHÉP:
- Sáng tạo góc máy, ánh sáng, bố cục trong phạm vi contract.`

export const PRODUCTION_GLOBAL_RULES = `=== QUY TẮC CHUNG (mọi ảnh) ===
- Nguồn chuẩn: pack + snapshot (nếu đã khóa) — không lịch sử chat cũ.
- Khung 9:16; một PNG/lượt; tuân CHỐNG LỆCH + KHỐI DỮ LIỆU.
- Logo gốc chỉ cover — không vẽ lại; ảnh cảnh không logo.`

export type ProductionPackFormatMeta = {
  episodeNumber?: number
  lockVersion?: number
  snapshotHash?: string
  lockedAt?: string
  hasTiktokCover?: boolean
}

export function formatProductionPack(
  script: ProductionQaScriptInput & { hook?: string; caption?: string; hashtags?: string[] },
  report: ProductionPreflightReport,
  meta?: ProductionPackFormatMeta,
): string {
  const introRaw = script.introduction ?? ''
  const intro = stripProductionLock(stripEnvironmentPlan(introRaw))
  const bible = parseVisualBibleFromIntroduction(introRaw)
  const plan = readEnvironmentPlan(introRaw)
  const slices = script.scenes.map((s) => ({
    sceneOrder: s.sceneOrder,
    visualDescription: s.visualDescription,
    imagePromptEn: s.imagePromptEn,
    narration: s.narration,
  }))
  const charLock = resolveCharacterProfileLock(introRaw, slices)
  const lock = report.productionLock
  const lockVersion = meta?.lockVersion ?? lock?.version
  const snapshotHash = meta?.snapshotHash
  const brand = resolveContentBrand(meta?.episodeNumber)
  const coverLogoNote = productionLogoNote(meta?.episodeNumber)
  const sceneBrandingNote = productionSceneBrandingNote(meta?.episodeNumber)

  const lines: string[] = [
    brand.packHeader,
    '',
    '=== PRODUCTION IDENTITY ===',
    ...(meta?.episodeNumber != null ? [formatEpisodeLabel(meta.episodeNumber, brand)] : []),
    `Video title: ${script.title}`,
    `Script ID: ${script.id}`,
    lockVersion != null ? `Production Lock: v${lockVersion}${meta?.lockedAt ? ` — ${meta.lockedAt}` : lock ? ` — ${lock.lockedAt}` : ''}` : 'Production Lock: chưa khóa.',
    snapshotHash ? `Snapshot hash: ${snapshotHash}` : '',
    `Preflight (rule-based): ${report.blockerCount} BLOCKER, ${report.warningCount} WARNING — ${report.readyForProduction ? 'sẵn sàng' : 'cần xử lý BLOCKER'}.`,
    '',
    PRODUCTION_CHATGPT_WORKFLOW,
    '',
    PRODUCTION_CHATGPT_PER_SCENE_COMMANDS,
    '',
    PRODUCTION_CHATGPT_SCENE_DATA_GUIDE,
    '',
    PRODUCTION_CHATGPT_SEQUENTIAL_IMAGE_WORKFLOW,
    '',
    PRODUCTION_CHATGPT_IMAGE_VISUAL_STANDARDS,
    '',
    PRODUCTION_CONTENT_ANTI_DRIFT_RULES,
    '',
    ...(lockVersion != null ? [PRODUCTION_SNAPSHOT_SOURCE_RULES, ''] : []),
    PRODUCTION_GLOBAL_RULES,
    VISUAL_CONSISTENCY_V2_SCENE_DRAFT.split('\n').slice(0, 2).join('\n'),
    `Cover logo: ${coverLogoNote}`,
    `Scene overlay: ${sceneBrandingNote}`,
    '',
  ].filter((line) => line !== '')

  if (bible) lines.push(formatVisualBibleCopyBlock(bible), '')
  if (plan) {
    lines.push('=== ENVIRONMENT (đã áp dụng) ===', `Primary: ${plan.primaryEnvironment}`, plan.environmentDescription, '')
  }
  const charBlock = buildCharacterLockCopyBlock(charLock)
  if (charBlock) lines.push('=== CHARACTER REFERENCE ===', charBlock, '')
  if (charLock.summaryLines.length) {
    lines.push('=== EQUIPMENT CONSISTENCY ===', '- Giữ đúng thiết bị trong Visual Bible / sceneVisual / equipmentLock từng cảnh.', '')
  }

  const refManifest = buildProductionReferenceManifest({
    episodeNumber: meta?.episodeNumber,
    visualBibleSummary: charLock.summaryLines.slice(0, 2).join(' · ') || undefined,
    useApprovedCoverAsReference: Boolean(meta?.hasTiktokCover),
  })
  lines.push(formatProductionReferencePackBlock(refManifest, meta?.episodeNumber), '')

  lines.push(
    '=== KHỐI COVER | cover.png ===',
    'Lệnh: «Tạo cover» — nguồn duy nhất cho cover.png.',
    PRODUCTION_COVER_ASPECT_NOTE,
    visualConsistencyV2CoverCopy(meta?.episodeNumber),
    `Tiêu đề bìa / chữ cover (CHỈ chữ được phép trên ảnh bìa): ${productionCoverDisplayTitle(script.title)}`,
    'Must not: số cảnh, narration, screenText cảnh.',
    '',
  )

  lines.push(
    `=== KHỐI TỪNG CẢNH (${report.contracts.length}) ===`,
    '«Tạo ảnh N» → chỉ Scene NN / khối CẢNH NN tương ứng.',
    '',
  )
  for (const c of report.contracts) {
    lines.push(formatSceneContractForPack(c), '')
  }

  lines.push('=== PREFLIGHT (rule-based) ===')
  if (report.findings.length === 0) {
    lines.push('(Không có phát hiện rule-based.)')
  } else {
    for (const f of report.findings) {
      const sc = f.sceneOrder ? `Cảnh ${f.sceneOrder}` : 'Script'
      lines.push(`[${f.severity}] ${sc} — ${f.message}`)
    }
  }

  lines.push('', '=== KỊCH BẢN (tham chiếu ngắn — không sửa) ===', intro.slice(0, 480))
  return lines.join('\n').trimEnd() + '\n'
}