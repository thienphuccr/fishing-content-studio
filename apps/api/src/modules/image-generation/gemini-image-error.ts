import { HttpException, HttpStatus, ServiceUnavailableException } from '@nestjs/common'
import { ApiError } from '@google/genai'

export function mapGeminiImageErrorToHttpException(error: unknown): HttpException {
  if (error instanceof HttpException) return error

  const message = error instanceof Error ? error.message : String(error)

  if (process.env.VITEST && /automated tests|Không gọi Gemini Image/i.test(message)) {
    return new ServiceUnavailableException('Gemini Image bị tắt trong kiểm thử tự động.')
  }

  if (error instanceof ApiError) {
    const status = error.status ?? 500
    const bodyMessage = message
    if (status === 429) {
      return new HttpException(
        'Gemini Image đang giới hạn tần suất hoặc hết quota. Thử lại sau hoặc chọn Flux Schnell.',
        HttpStatus.TOO_MANY_REQUESTS,
      )
    }
    if (status === 403 || /billing|payment|permission/i.test(bodyMessage)) {
      return new ServiceUnavailableException(
        'Gemini Image từ chối quyền hoặc cần bật thanh toán. Kiểm tra AI Studio rồi thử Flux Schnell nếu cần.',
      )
    }
    if (status === 404 || /model.*not found|not supported/i.test(bodyMessage)) {
      return new ServiceUnavailableException(
        'Model Gemini Image không khả dụng. Dùng Nano Banana (ví dụ gemini-3.1-flash-image) qua generateContent, không Imagen.',
      )
    }
    if (status === 400) {
      return new ServiceUnavailableException(`Gemini Image từ chối yêu cầu: ${bodyMessage.slice(0, 200)}`)
    }
    return new ServiceUnavailableException(`Gemini Image lỗi HTTP ${status}. Không tự chuyển sang Flux.`)
  }

  if (/Thiếu GEMINI_API_KEY|GEMINI_IMAGE_MODEL/i.test(message)) {
    return new ServiceUnavailableException('Thiếu cấu hình Gemini Image. Kiểm tra GEMINI_API_KEY và GEMINI_IMAGE_MODEL.')
  }
  if (/quota|billing|429|RESOURCE_EXHAUSTED/i.test(message)) {
    return new HttpException(
      'Gemini Image hết quota hoặc bị giới hạn. Chọn Flux Schnell để thử lại chủ động.',
      HttpStatus.TOO_MANY_REQUESTS,
    )
  }
  if (/timeout|quá thời gian/i.test(message)) {
    return new ServiceUnavailableException('Gemini Image quá thời gian. Thử lại hoặc chọn Flux Schnell.')
  }

  return new ServiceUnavailableException(message || 'Gemini Image thất bại.')
}