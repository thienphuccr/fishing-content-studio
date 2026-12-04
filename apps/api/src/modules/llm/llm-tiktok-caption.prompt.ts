import { parseEpisodeNumberFromTitle, resolveContentBrand, type TikTokCaptionScriptContext } from '@fcs/shared'

/** Hướng dẫn caption/hashtag trong JSON draft kịch bản. */
export function draftTikTokCaptionGuidance(episodeNumber?: number | null): string {
  const brand = resolveContentBrand(episodeNumber)
  return `TikTok đăng tay (caption + hashtags — cùng JSON kịch bản):

Caption V2 (tiếng Việt, phần không gồm hashtag):
- Cấu trúc: (1) hook mở — câu hỏi/so sánh/hiểu lầm thực tế khi câu; (2) 1–2 ý chính ngắn, có từ khóa chủ đề; (3) một câu hỏi tương tác gắn chủ đề (kinh nghiệm anh em).
- Độ dài ưu tiên ~120–250 ký tự (tối đa ~280); emoji tối đa 2–3, không spam.
- Tự nhiên với cộng đồng câu cá VN — không máy móc, không "Phân tích chi tiết…", không "Trong video này chúng ta…".
- Không sao chép title/hook; không chép narration dài; không thêm số liệu/thử nghiệm/kết luận không có trong cảnh.
- Giữ cùng độ điều kiện với narration: "thường", "có thể", "tùy" khi so sánh đồ câu/PE/dây/cần; không giật tít sai.
- KHÔNG viết "dễ ném xa hơn", "mượt và ném xa hơn" cho PE 8 nếu narration chỉ nói "có thể hỗ trợ ném xa".
- KHÔNG tự thêm bối cảnh hồ/sông/biển/ra hồ trừ khi title/narration đã nhắc địa hình nước cụ thể.
- Không quảng cáo sản phẩm nếu video không gọi tên sản phẩm cụ thể.

Hashtag:
- Đúng 3–5 tag, ưu tiên 4; BẮT BUỘC có ${brand.brandHashtag}; các tag còn lại theo chủ đề video (vd. #daype #maycau), không dùng cùng một bộ #cauca #docau cho mọi video.
- Không #fyp #viral #xuhuong; không trùng; không khoảng trắng trong tag.`
}

export function buildRegenerateTikTokCaptionPrompt(
  script: TikTokCaptionScriptContext & { sceneSummaries?: string[] },
  retryHint?: string,
): string {
  const episode = script.episodeNumber ?? parseEpisodeNumberFromTitle(script.title)
  const brand = resolveContentBrand(episode)
  const scenes =
    script.sceneSummaries?.length
      ? script.sceneSummaries.map((s, i) => `Cảnh ${i + 1}: ${s}`).join('\n')
      : script.narrations.map((s, i) => `Cảnh ${i + 1}: ${s}`).join('\n')

  return `Tạo caption TikTok và hashtag cho video ${brand.channelName} (chỉ metadata đăng tay — KHÔNG viết lại kịch bản).

${draftTikTokCaptionGuidance(episode)}

Dữ liệu video:
- Title: ${script.title}
- Hook: ${script.hook}
- Lời thoại từng cảnh:
${scenes}
${retryHint ? `\nLần trước chưa đạt: ${retryHint}\nSửa theo hướng dẫn trên.` : ''}

Trả DUY NHẤT JSON:
{"caption":"","hashtags":["${brand.brandHashtag}","#tagChuDe1","#tagChuDe2","#tagChuDe3"]}`
}