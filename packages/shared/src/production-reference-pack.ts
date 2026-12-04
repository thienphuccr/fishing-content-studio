import {
  FISHING_LAB_LOGO_STUDIO_PATH,
  productionLogoNote,
  resolveContentBrand,
} from './content-brand'

/** @deprecated dùng resolveContentBrand(episode).logoStudioPath */
export const PRODUCTION_LOGO_RELATIVE_PATH = FISHING_LAB_LOGO_STUDIO_PATH

export type ProductionReferenceManifest = {
  logo: {
    studioRelativePath: string
    attachForExternalChatGpt: string
  }
  character: {
    mode: 'visual_bible_text' | 'none'
    note: string
  }
  equipment: {
    note: string
  }
  coverAsSceneReference?: string
}

export function buildProductionReferenceManifest(input?: {
  episodeNumber?: number
  hasCoverOnDisk?: boolean
  visualBibleSummary?: string
  useApprovedCoverAsReference?: boolean
}): ProductionReferenceManifest {
  const brand = resolveContentBrand(input?.episodeNumber)
  return {
    logo: {
      studioRelativePath: brand.logoStudioPath,
      attachForExternalChatGpt: `${brand.logoAttachForChatGpt} Prompt text không chuyển ảnh sang tab ChatGPT mới. Logo reference chỉ cho cover.png.`,
    },
    character: {
      mode: input?.visualBibleSummary ? 'visual_bible_text' : 'none',
      note: input?.visualBibleSummary
        ? `Theo Visual Bible: ${input.visualBibleSummary}`
        : 'Chưa khóa nhân vật cụ thể — không mặc định một nhân vật cho mọi video.',
    },
    equipment: {
      note: 'Thiết bị theo Scene Contract / Equipment Lock từng cảnh — không suy thêm spec.',
    },
    coverAsSceneReference: input?.useApprovedCoverAsReference
      ? 'Có thể tham chiếu cover đã duyệt cho lighting/branding (không copy bố cục cover vào scene).'
      : undefined,
  }
}

export function formatProductionReferencePackBlock(
  manifest: ProductionReferenceManifest,
  episodeNumber?: number,
): string {
  const lines = [
    '=== REFERENCE PACK (đính kèm khi tạo ảnh ngoài Studio) ===',
    manifest.logo.attachForExternalChatGpt,
    `Cover: ${productionLogoNote(episodeNumber)}`,
    'Scene images: không đính kèm logo, không overlay logo trên ảnh cảnh.',
    `Character: ${manifest.character.note}`,
    `Equipment: ${manifest.equipment.note}`,
  ]
  if (manifest.coverAsSceneReference) lines.push(manifest.coverAsSceneReference)
  return lines.join('\n')
}