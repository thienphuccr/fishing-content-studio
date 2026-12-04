const NO_HUMAN_MARKERS =
  /không có người|không người|không thêm người|no anglers?|no people|no humans?|no divers|without (people|anglers)/i

/** Cảnh không có con người — không thêm cần thủ. */
export function sceneOmitsHumanSubjects(visualDescription: string, imagePromptEn: string): boolean {
  const blob = `${visualDescription} ${imagePromptEn}`.toLowerCase()
  if (NO_HUMAN_MARKERS.test(blob)) return true
  if (/cần thủ|angler|over-the-shoulder|hands only|fisherman/i.test(blob)) return false
  if (
    /underwater|dưới nước/.test(blob) &&
    /địa hình đáy|đáy hồ|drop-off|bottom contour|fish school|gờ sâu|ledges/i.test(blob) &&
    !/cần thủ|angler/.test(blob)
  ) {
    return true
  }
  return false
}