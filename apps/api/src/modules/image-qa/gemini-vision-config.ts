import { BadRequestException } from '@nestjs/common'
import { geminiModel } from '../llm/llm.types'

export function geminiVisionQaModel(): string {
  const custom = process.env.GEMINI_VISION_MODEL?.trim()
  if (custom) return custom
  return geminiModel()
}

/** Model tạo ảnh — không dùng cho vision QA. */
const IMAGE_GEN_MODEL_PATTERN = /(?:^gemini-[\d.]+-flash-image\b|-image-preview\b|imagen)/i

export function assertGeminiVisionModelConfigured(): string {
  const model = geminiVisionQaModel()
  if (!model || model === 'off' || model === 'disabled') {
    throw new BadRequestException(
      'Thiếu GEMINI_VISION_MODEL/GEMINI_MODEL — cấu hình model text+vision (vd. gemini-3.5-flash-lite).',
    )
  }
  if (IMAGE_GEN_MODEL_PATTERN.test(model)) {
    throw new BadRequestException(
      `Model "${model}" là model tạo ảnh — đặt GEMINI_VISION_MODEL sang model hỗ trợ vision+JSON (không dùng *-image).`,
    )
  }
  return model
}

export function resolveGeminiVisionRuntime() {
  return {
    model: assertGeminiVisionModelConfigured(),
    fallbackModel: geminiModel(),
    customVisionModel: Boolean(process.env.GEMINI_VISION_MODEL?.trim()),
  }
}

export function mapGeminiVisionError(error: unknown): string {
  const msg = error instanceof Error ? error.message : String(error)
  if (/404|not found|invalid model/i.test(msg)) {
    return 'Model Gemini Vision không tồn tại hoặc không khả dụng — kiểm tra GEMINI_VISION_MODEL.'
  }
  if (/429|quota|rate limit/i.test(msg)) {
    return 'Gemini Vision hết quota hoặc rate limit — thử lại sau.'
  }
  if (/403|permission|api key/i.test(msg)) {
    return 'Gemini API key hoặc quyền không hợp lệ.'
  }
  if (/timeout|quá thời gian|aborted/i.test(msg)) {
    return 'Gemini Vision quá thời gian — thử lại hoặc tăng GEMINI_VISION_TIMEOUT_MS.'
  }
  return msg
}