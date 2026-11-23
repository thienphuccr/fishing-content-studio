import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common'
import { DraftRecoveryStatus, Prisma, type DraftRecovery } from '@prisma/client'
import type { DraftPlan } from '@fcs/shared'
import { PrismaService } from '../../database/prisma.service'
import { DraftPipelineError } from '../llm/llm-draft-pipeline'
import { buildDraftPipelineFailureLog } from '../llm/llm-draft-validation'
import { runDraftPipelineFromOptions } from '../llm/llm-schema'
import { scrubRecoveryRawText } from './draft-recovery.scrub'
import { DRAFT_RECOVERY_PIPELINE_VERSION } from './draft-recovery.constants'
import { presentDraftRecovery, type DraftRecoveryDto } from './draft-recovery.present'
import { UpdateDraftRecoveryDto } from './dto/update-draft-recovery.dto'
import { ApplyDraftRecoveryDto } from './dto/apply-draft-recovery.dto'
import { GeminiJsonParseError, parseGeminiDraftJsonText } from '../llm/llm-gemini-json'
import {
  createScriptFromAiDraftInTx,
  replaceScriptFromAiDraftInTx,
} from './script-ai-draft-persist'
import {
  finalizeRecoveryRecovered,
  lockPendingDraftRecoveryOrThrow,
  lockScriptForUserOrThrow,
} from './draft-recovery-lock'

export type CreateDraftRecoveryInput = {
  userId: string
  ideaId: string | null
  topic: string
  pillar?: string
  category?: string
  durationMode: 'auto' | 'manual'
  plan: DraftPlan
  rawText?: string
  workingJson?: unknown
  failureStage: string
  failureErrorCode: string
  failureMessage: string
  targetScriptId?: string | null
  targetScriptUpdatedAt?: Date | null
}

export type DraftRecoveryValidateResult =
  | { ok: true; sceneCount: number; autoFixes: string[] }
  | { ok: false; stage: string; errorCode: string; message: string }

@Injectable()
export class DraftRecoveryService {
  private readonly logger = new Logger(DraftRecoveryService.name)

  constructor(private readonly prisma: PrismaService) {}

  async listPending(userId: string, limit = 20): Promise<DraftRecoveryDto[]> {
    const rows = await this.prisma.draftRecovery.findMany({
      where: { userId, status: DraftRecoveryStatus.PENDING },
      orderBy: { createdAt: 'desc' },
      take: Math.min(50, Math.max(1, limit)),
    })
    return rows.map(presentDraftRecovery)
  }

  async getOwned(userId: string, id: string): Promise<DraftRecoveryDto & { rawGeminiText?: string }> {
    const row = await this.requireOwned(userId, id)
    const dto = presentDraftRecovery(row)
    return {
      ...dto,
      rawGeminiText: row.rawGeminiText ?? undefined,
    }
  }

  async create(input: CreateDraftRecoveryInput): Promise<DraftRecovery> {
    const rawGeminiText = input.rawText ? scrubRecoveryRawText(input.rawText) : null
    const data: Prisma.DraftRecoveryCreateInput = {
      user: { connect: { id: input.userId } },
      idea: input.ideaId ? { connect: { id: input.ideaId } } : undefined,
      topic: input.topic,
      pillar: input.pillar ?? null,
      category: input.category ?? null,
      durationMode: input.durationMode,
      planJson: input.plan as Prisma.InputJsonValue,
      pipelineVersion: DRAFT_RECOVERY_PIPELINE_VERSION,
      rawGeminiText,
      ...(input.workingJson !== undefined
        ? { workingJson: input.workingJson as Prisma.InputJsonValue }
        : {}),
      failureStage: input.failureStage,
      failureErrorCode: input.failureErrorCode,
      failureMessage: input.failureMessage.slice(0, 4000),
      targetScriptId: input.targetScriptId ?? null,
      targetScriptUpdatedAt: input.targetScriptUpdatedAt ?? null,
      status: DraftRecoveryStatus.PENDING,
    }
    try {
      return await this.prisma.draftRecovery.create({ data })
    } catch (error) {
      this.logger.warn(`draft recovery persist failed: ${error instanceof Error ? error.message : String(error)}`)
      throw error
    }
  }

  async updateContent(userId: string, id: string, dto: UpdateDraftRecoveryDto): Promise<DraftRecoveryDto> {
    const row = await this.requirePending(userId, id)
    assertPipelineVersion(row.pipelineVersion)
    let workingJson = row.workingJson
    let rawGeminiText = row.rawGeminiText
    if (dto.rawGeminiText !== undefined) {
      rawGeminiText = scrubRecoveryRawText(dto.rawGeminiText)
      try {
        workingJson = parseGeminiDraftJsonText(rawGeminiText) as Prisma.JsonValue
      } catch {
        // Giữ JSON cũ nếu cú pháp vẫn lỗi — user có thể sửa tiếp hoặc gửi workingJson trực tiếp.
      }
    }
    if (dto.workingJson !== undefined) {
      workingJson = dto.workingJson as Prisma.JsonValue
    }
    const updated = await this.prisma.draftRecovery.update({
      where: { id: row.id },
      data: {
        rawGeminiText,
        workingJson: workingJson ?? Prisma.JsonNull,
      },
    })
    return presentDraftRecovery(updated)
  }

  resolveWorkingPayload(row: DraftRecovery): unknown {
    if (row.workingJson != null && typeof row.workingJson === 'object') {
      return row.workingJson
    }
    if (row.rawGeminiText?.trim()) {
      return parseGeminiDraftJsonText(row.rawGeminiText)
    }
    throw new BadRequestException('Recovery không có JSON để kiểm tra — hãy dán/sửa nội dung trước.')
  }

  validateRow(row: DraftRecovery): DraftRecoveryValidateResult {
    assertPipelineVersion(row.pipelineVersion)
    const plan = row.planJson as DraftPlan
    const durationMode = row.durationMode === 'auto' ? 'auto' : 'manual'
    try {
      const payload = this.resolveWorkingPayload(row)
      const result = runDraftPipelineFromOptions(payload, { plan, durationMode })
      return {
        ok: true,
        sceneCount: result.draft.scenes.length,
        autoFixes: result.autoFixes.map((f) => `${f.field}:${f.action}`),
      }
    } catch (error) {
      const fail = buildDraftPipelineFailureLog(error, 0)
      if (error instanceof DraftPipelineError) {
        return { ok: false, stage: error.stage, errorCode: error.errorCode, message: error.message }
      }
      if (error instanceof GeminiJsonParseError) {
        return { ok: false, stage: 'gemini_json_parse', errorCode: 'gemini_json_invalid', message: error.message }
      }
      return { ok: false, stage: fail.stage, errorCode: fail.errorCode, message: fail.message }
    }
  }

  async validate(userId: string, id: string): Promise<DraftRecoveryValidateResult> {
    const row = await this.requirePending(userId, id)
    return this.validateRow(row)
  }

  async apply(userId: string, id: string, dto: ApplyDraftRecoveryDto) {
    if (dto.confirm !== true) {
      throw new BadRequestException('Cần xác nhận apply.')
    }
    const owned = await this.prisma.draftRecovery.findFirst({ where: { id, userId } })
    if (!owned) {
      throw new NotFoundException('Không tìm thấy draft recovery.')
    }
    if (owned.status === DraftRecoveryStatus.RECOVERED) {
      throw new ConflictException('Recovery đã được áp dụng.')
    }
    if (owned.status !== DraftRecoveryStatus.PENDING) {
      throw new BadRequestException('Recovery không còn ở trạng thái chờ xử lý.')
    }

    const check = this.validateRow(owned)
    if (!check.ok) {
      throw new BadRequestException({
        message: check.message,
        stage: check.stage,
        errorCode: check.errorCode,
      })
    }

    const plan = owned.planJson as DraftPlan
    const durationMode = owned.durationMode === 'auto' ? 'auto' : 'manual'
    const payload = this.resolveWorkingPayload(owned)
    const result = runDraftPipelineFromOptions(payload, { plan, durationMode })

    return this.prisma.$transaction(async (tx) => {
      const locked = await lockPendingDraftRecoveryOrThrow(tx, id, userId)

      if (dto.targetScriptId) {
        const script = await lockScriptForUserOrThrow(tx, dto.targetScriptId, userId)
        if (locked.targetScriptUpdatedAt && script.updatedAt > locked.targetScriptUpdatedAt) {
          throw new ConflictException('Kịch bản đã thay đổi sau khi lưu recovery — không ghi đè.')
        }
        const applied = await replaceScriptFromAiDraftInTx(
          tx,
          script.id,
          result.draft,
          plan,
          durationMode,
        )
        await finalizeRecoveryRecovered(tx, id, userId, script.id)
        return applied
      }

      const created = await createScriptFromAiDraftInTx(
        tx,
        userId,
        locked.ideaId,
        result.draft,
        plan,
        durationMode,
      )
      await finalizeRecoveryRecovered(tx, id, userId, created.id)
      return created
    })
  }

  async discard(userId: string, id: string): Promise<DraftRecoveryDto> {
    const row = await this.requireOwned(userId, id)
    if (row.status === DraftRecoveryStatus.DISCARDED) {
      return presentDraftRecovery(row)
    }
    if (row.status === DraftRecoveryStatus.RECOVERED) {
      throw new BadRequestException('Recovery đã áp dụng — không discard.')
    }
    const updated = await this.prisma.draftRecovery.update({
      where: { id: row.id },
      data: { status: DraftRecoveryStatus.DISCARDED },
    })
    return presentDraftRecovery(updated)
  }

  private async requireOwned(userId: string, id: string): Promise<DraftRecovery> {
    const row = await this.prisma.draftRecovery.findFirst({ where: { id, userId } })
    if (!row) throw new NotFoundException('Không tìm thấy draft recovery.')
    return row
  }

  private async requirePending(userId: string, id: string): Promise<DraftRecovery> {
    const row = await this.requireOwned(userId, id)
    if (row.status !== DraftRecoveryStatus.PENDING) {
      throw new BadRequestException('Recovery không còn ở trạng thái chờ xử lý.')
    }
    return row
  }
}

function assertPipelineVersion(version: number) {
  if (version !== DRAFT_RECOVERY_PIPELINE_VERSION) {
    throw new ConflictException(
      `Phiên bản pipeline recovery (${version}) không tương thích với hiện tại (${DRAFT_RECOVERY_PIPELINE_VERSION}).`,
    )
  }
}