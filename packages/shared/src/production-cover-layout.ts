/** Quy chuẩn bố cục cover.png — TikTok, Facebook Reels, YouTube Shorts (chỉ cover, không scene). */

export const PRODUCTION_COVER_ASPECT_NOTE =
  'Tỷ lệ 9:16; ưu tiên 1080×1920. Dùng chung cho TikTok, Facebook Reels và YouTube Shorts.'

export const PRODUCTION_COVER_LAYOUT_RULES = `- Vùng an toàn theo chiều cao ảnh: 25%–75% — toàn bộ logo và tiêu đề phải nằm trong dải này.
- Logo gốc (đính kèm Reference Pack): căn trái; tâm logo trong khoảng 25%–32% chiều cao; lề trái ≥5% chiều rộng; không sát mép; không tự vẽ lại logo.
- Khung tiêu đề (toàn bộ cụm overlay): trong khoảng 34%–54% chiều cao; căn giữa theo chiều ngang; lề trái/phải ≥5% chiều rộng.
- Đảm bảo logo + tiêu đề không bị cắt khi nền tảng crop giữa ảnh theo tỷ lệ 1:1, 3:4 hoặc 4:5.
- Giữ phong cách hiện tại: chữ trắng/vàng, nền đen bo góc viền vàng; giữ nguyên nội dung tiêu đề pack và file logo gốc.
- Không số cảnh; không layout screenText cảnh; không chú thích narration dưới kiểu scene_XX.`

export function formatProductionCoverCopyBlock(logoFileLine: string): string {
  return [
    '=== Visual Consistency V2 — Ảnh bìa (cover.png) — đa nền tảng ===',
    logoFileLine,
    PRODUCTION_COVER_ASPECT_NOTE,
    PRODUCTION_COVER_LAYOUT_RULES,
  ].join('\n')
}

export function formatProductionCoverDraftBlock(logoStyleLine: string): string {
  return [
    'Visual Consistency V2 — Ảnh bìa cover.png (riêng, không áp layout cảnh; đa nền tảng):',
    logoStyleLine,
    PRODUCTION_COVER_ASPECT_NOTE,
    PRODUCTION_COVER_LAYOUT_RULES,
  ].join('\n')
}