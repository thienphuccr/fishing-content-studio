import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common'
import type { GeneratedImageAsset, ScriptScene } from '@prisma/client'

export function assertImageBelongsToScene(
  asset: GeneratedImageAsset,
  scene: Pick<ScriptScene, 'id' | 'scriptId' | 'generatedImageAssetId'>,
) {
  if (asset.scriptId && asset.scriptId !== scene.scriptId) {
    throw new ForbiddenException('Ảnh không thuộc kịch bản này.')
  }
  if (asset.sceneId) {
    if (asset.sceneId !== scene.id) {
      throw new ForbiddenException('Ảnh không thuộc cảnh này.')
    }
    return
  }
  if (scene.generatedImageAssetId !== asset.id) {
    throw new ForbiddenException('Ảnh legacy chưa gán cảnh — chỉ dùng được qua cảnh đang chọn.')
  }
}

export function assertCanSelectImageForScene(
  asset: GeneratedImageAsset,
  scene: Pick<ScriptScene, 'id' | 'generatedImageAssetId'>,
) {
  if (asset.sceneId) {
    if (asset.sceneId !== scene.id) {
      throw new ForbiddenException('Không chọn được ảnh của cảnh khác.')
    }
    return
  }
  if (scene.generatedImageAssetId !== asset.id) {
    throw new ForbiddenException('Ảnh legacy chưa gán cảnh — chỉ giữ được bản đang chọn, hãy tạo ảnh mới để đổi.')
  }
}

export function isLegacySceneImage(asset: Pick<GeneratedImageAsset, 'sceneId' | 'id'>, scene: Pick<ScriptScene, 'generatedImageAssetId'>) {
  return !asset.sceneId && scene.generatedImageAssetId === asset.id
}

export function assertCanDeleteSceneImage(
  asset: GeneratedImageAsset,
  scene: Pick<ScriptScene, 'id' | 'generatedImageAssetId'>,
  otherSceneRefs: number,
) {
  if (scene.generatedImageAssetId === asset.id) {
    throw new ConflictException('Đang dùng ảnh này để render — hãy chọn ảnh khác trước khi xóa.')
  }
  if (otherSceneRefs > 0) {
    throw new ConflictException('Ảnh đang được cảnh khác sử dụng — không thể xóa.')
  }
}

export function assertImageFound<T>(row: T | null): T {
  if (!row) throw new NotFoundException('Không tìm thấy ảnh.')
  return row
}