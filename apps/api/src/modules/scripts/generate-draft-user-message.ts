/** Thông báo người dùng khi pipeline draft fail — không lộ chi tiết kỹ thuật nếu có thể. */
export function userFacingGenerateDraftFailure(message: string, errorCode?: string): string {
  if (/hook mở đầu|hỏi tương tác|caption/i.test(message)) {
    return 'AI đã tạo kịch bản nhưng phần mở đầu chưa đạt yêu cầu. Vui lòng thử lại.'
  }
  if (errorCode === 'tiktok_metadata' || errorCode === 'caption_dump') {
    return 'AI đã tạo kịch bản nhưng metadata TikTok chưa đạt. Vui lòng thử lại.'
  }
  return message
}

export function isCaptionMetadataPipelineError(message: string): boolean {
  return /hook mở đầu|hỏi tương tác|mở đầu quá chung|metadata TikTok/i.test(message)
}