import {
  buildSceneImageContracts,
  compileLockedCoverPrompt,
  compileLockedSceneImagePrompt,
  computeProductionSnapshotHash,
  productionCoverDisplayTitle,
  productionLogoNote,
  readProductionLock,
  resolveContentBrand,
  resolveProductionEpisodeNumber,
  visualConsistencyV2CoverCopy,
} from '@fcs/shared'

export const ADOBE_FIREFLY_URL = 'https://firefly.adobe.com/'

export type AdobeFireflyModelId = 'flare' | 'sunburst'

export const ADOBE_FIREFLY_MODEL_OPTIONS: { id: AdobeFireflyModelId; label: string; hint: string }[] = [
  { id: 'flare', label: 'GPT Image 2.6 Flare', hint: 'Ưu tiên nhanh (mặc định)' },
  { id: 'sunburst', label: 'GPT Image 2.6 Sunburst', hint: 'Ưu tiên chất lượng' },
]

const MODEL_PREF_KEY = 'fcs-adobe-firefly-model'

export function readAdobeFireflyModelPref(): AdobeFireflyModelId {
  try {
    const v = localStorage.getItem(MODEL_PREF_KEY)
    if (v === 'sunburst' || v === 'flare') return v
  } catch {
    /* ignore */
  }
  return 'flare'
}

export function saveAdobeFireflyModelPref(model: AdobeFireflyModelId): void {
  try {
    localStorage.setItem(MODEL_PREF_KEY, model)
  } catch {
    /* ignore */
  }
}

function modelLabel(model: AdobeFireflyModelId): string {
  return ADOBE_FIREFLY_MODEL_OPTIONS.find((o) => o.id === model)?.label ?? 'GPT Image 2.6 Flare'
}

function adobeFireflyPreamble(
  model: AdobeFireflyModelId,
  asset: 'cover' | 'scene',
  episodeNumber?: number,
): string {
  const assetVi = asset === 'cover' ? 'cover.png (ảnh bìa)' : 'một cảnh scene_XX'
  return [
    '=== ADOBE FIREFLY — TẠO MỘT ẢNH 9:16 (thủ công trên firefly.adobe.com) ===',
    `Chọn model trên Firefly: ${modelLabel(model)} (${model === 'flare' ? 'nhanh' : 'chất lượng'}).`,
    `Một lượt sinh = một PNG 9:16 độc lập cho ${assetVi}; không collage, không batch nhiều cảnh.`,
    'Giữ đúng nội dung và chữ tiếng Việt theo Production Lock bên dưới.',
    asset === 'cover'
      ? `Cover: ${productionLogoNote(episodeNumber)}`
      : 'Ảnh cảnh: số cảnh (vòng tròn vàng) + screenText trắng/vàng; không logo trên ảnh cảnh.',
    'Photorealistic documentary; không thêm chữ/thông số ngoài khóa.',
    '',
  ].join('\n')
}

export type AdobeFireflyPromptResult = { ok: true; text: string } | { ok: false; message: string }

export function buildAdobeFireflyScenePrompt(input: {
  introduction: string
  title: string
  sceneOrder: number
  model: AdobeFireflyModelId
  episodeNumber?: number
}): AdobeFireflyPromptResult {
  const lock = readProductionLock(input.introduction)
  if (!lock) {
    return { ok: false, message: 'Chưa có Production Lock — duyệt/khóa kịch bản trước khi copy prompt Adobe.' }
  }
  const episodeNumber =
    input.episodeNumber ?? resolveProductionEpisodeNumber(undefined, lock.scriptTitle || input.title)
  const contracts = buildSceneImageContracts(input.introduction, lock.scenes, episodeNumber)
  const contract = contracts.find((c) => c.sceneNumber === input.sceneOrder)
  if (!contract) {
    return { ok: false, message: `Không tìm contract cảnh ${input.sceneOrder} trong Production Lock.` }
  }
  const snapshotHash = computeProductionSnapshotHash(lock)
  const compiled = compileLockedSceneImagePrompt({
    lockVersion: lock.version,
    snapshotHash,
    contract,
    episodeNumber,
  })
  const brand = resolveContentBrand(episodeNumber)
  const text = [
    adobeFireflyPreamble(input.model, 'scene', episodeNumber),
    `Scene ${String(input.sceneOrder).padStart(2, '0')} — ${brand.channelName}`,
    '',
    compiled.text,
    '',
    'Sau khi tạo trên Adobe: tải PNG và Upload ảnh vào Studio cho đúng cảnh.',
  ].join('\n')
  return { ok: true, text }
}

export function buildAdobeFireflyCoverPrompt(input: {
  introduction: string
  title: string
  model: AdobeFireflyModelId
  episodeNumber?: number
}): AdobeFireflyPromptResult {
  const lock = readProductionLock(input.introduction)
  if (!lock) {
    return { ok: false, message: 'Chưa có Production Lock — duyệt/khóa kịch bản trước khi copy prompt Adobe.' }
  }
  const episodeNumber =
    input.episodeNumber ?? resolveProductionEpisodeNumber(undefined, lock.scriptTitle || input.title)
  const coverTitle = productionCoverDisplayTitle(lock.scriptTitle || input.title)
  const compiled = compileLockedCoverPrompt({
    lockVersion: lock.version,
    title: coverTitle,
    episodeNumber,
  })
  const text = [
    adobeFireflyPreamble(input.model, 'cover', episodeNumber),
    visualConsistencyV2CoverCopy(episodeNumber),
    '',
    compiled.text,
    '',
    'Đính kèm logo gốc khi tạo trên Adobe. Sau khi có PNG: Upload ảnh bìa trong Studio.',
  ].join('\n')
  return { ok: true, text }
}