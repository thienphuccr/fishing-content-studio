import {
  BadGatewayException,
  GatewayTimeoutException,
  HttpException,
  HttpStatus,
  InternalServerErrorException,
  ServiceUnavailableException,
} from '@nestjs/common'
import { ApiError } from '@google/genai'
import { geminiModel, llmProvider } from './llm.types'

const CONFIG_MISSING_KEY_PATTERN = /thiếu gemini_api_key/i
const LLM_TIMEOUT_PATTERN = /(gemini|llm) quá thời gian/i
const VITEST_GEMINI_BLOCK_PATTERN = /automated tests/i

export type LlmOperation = 'suggest' | 'draft'

export type LlmFailureLog = {
  event: 'llm.suggest.failed' | 'llm.generate_draft.failed'
  provider: string
  model: string
  durationMs: number
  providerStatus?: number
  message: string
}

function fallbackMessage(operation: LlmOperation) {
  return operation === 'suggest'
    ? 'Không gợi ý được chủ đề. Thử lại sau.'
    : 'Không tạo được bản nháp. Thử lại sau.'
}

function timeoutMessage(operation: LlmOperation) {
  return operation === 'suggest'
    ? 'Gợi ý chủ đề quá thời gian. Thử lại sau.'
    : 'Tạo bản nháp quá thời gian. Thử lại sau.'
}

export function readLlmProviderStatus(error: unknown): number | undefined {
  if (error instanceof ApiError && typeof error.status === 'number') {
    return error.status
  }
  if (error && typeof error === 'object' && 'status' in error) {
    const status = (error as { status: unknown }).status
    if (typeof status === 'number' && Number.isFinite(status)) return status
  }
  return undefined
}

export function scrubForLog(text: string): string {
  return text
    .replace(/\bAIza[\w-]{10,}\b/gi, '[REDACTED_KEY]')
    .replace(/\bAQ\.[\w-]+\b/g, '[REDACTED_KEY]')
    .replace(/Bearer\s+[^\s]+/gi, '[REDACTED_AUTH]')
    .replace(/apiKey[=:]\s*[^\s&]+/gi, 'apiKey=[REDACTED]')
}

export function buildLlmFailureLog(
  error: unknown,
  durationMs: number,
  operation: LlmOperation = 'draft',
): LlmFailureLog {
  const provider = llmProvider()
  const model = provider === 'gemini' ? geminiModel() : 'fake'
  const providerStatus = readLlmProviderStatus(error)
  const rawMessage = error instanceof Error ? error.message : String(error)
  return {
    event: operation === 'suggest' ? 'llm.suggest.failed' : 'llm.generate_draft.failed',
    provider,
    model,
    durationMs,
    ...(providerStatus !== undefined ? { providerStatus } : {}),
    message: scrubForLog(rawMessage).slice(0, 500),
  }
}

export function mapLlmErrorToHttpException(error: unknown, operation: LlmOperation = 'draft'): HttpException {
  const providerStatus = readLlmProviderStatus(error)
  const message = error instanceof Error ? error.message : ''

  if (CONFIG_MISSING_KEY_PATTERN.test(message)) {
    return new InternalServerErrorException('Cấu hình LLM chưa sẵn sàng. Liên hệ quản trị.')
  }

  if (VITEST_GEMINI_BLOCK_PATTERN.test(message)) {
    return new InternalServerErrorException('Gemini bị tắt trong môi trường kiểm thử tự động.')
  }

  if (LLM_TIMEOUT_PATTERN.test(message)) {
    return new GatewayTimeoutException(timeoutMessage(operation))
  }

  if (providerStatus === 429) {
    return new HttpException('Gemini đang giới hạn tần suất. Thử lại sau.', HttpStatus.TOO_MANY_REQUESTS)
  }

  if (providerStatus === 503 || providerStatus === 502) {
    return new ServiceUnavailableException('Gemini tạm thời không khả dụng. Thử lại sau.')
  }

  if (providerStatus === 401 || providerStatus === 403) {
    return new BadGatewayException('Không kết nối được nhà cung cấp AI. Kiểm tra cấu hình dịch vụ.')
  }

  return new InternalServerErrorException(fallbackMessage(operation))
}