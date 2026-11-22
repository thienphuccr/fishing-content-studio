export function buildScriptDraftPrompt(input: { topic: string; category?: string; extra?: string }) {
  const category = input.category?.trim() ? `Danh mục: ${input.category.trim()}` : 'Danh mục: không chỉ định'
  const extra = input.extra?.trim() ? `Ghi chú thêm: ${input.extra.trim()}` : ''
  return `Bạn là biên kịch nội dung câu cá cho video dọc TikTok (9:16), 15–60 giây, tiếng Việt tự nhiên, nói như người câu thật.

Chủ đề: ${input.topic.trim()}
${category}
${extra}

Yêu cầu bắt buộc:
- Viết bản NHÁP để người dùng kiểm tra và sửa trước khi dựng video. Không khẳng định đây là kịch bản cuối.
- 3 đến 5 cảnh. Mỗi cảnh có narration (lời đọc) và visualDescription (hình cần quay/cắt).
- Tổng độ dài mọi narration ≤ 800 ký tự (kể cả khoảng trắng).
- Có title, hook mở đầu cuốn, CTA cuối (cta), caption và hashtags tiếng Việt.
- Không bịa số liệu, thông số kỹ thuật, giá tiền, hoặc cam kết chắc chắn câu được cá / hiệu quả 100%.
- Không hướng dẫn nguy hiểm. Không copy nội dung có bản quyền.

Trả về DUY NHẤT một JSON (không markdown) theo dạng:
{
  "title": "string",
  "hook": "string",
  "cta": "string",
  "caption": "string",
  "hashtags": ["#tag"],
  "scenes": [
    { "narration": "string", "visualDescription": "string", "screenText": "string" }
  ]
}`
}
