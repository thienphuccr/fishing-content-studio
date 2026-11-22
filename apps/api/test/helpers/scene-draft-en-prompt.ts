/** Prompt EN đủ dài cho schema test — không gọi Cloudflare/Gemini. */
export function testImagePromptEn(sceneIndex: number): string {
  return (
    `Photorealistic vertical 9:16 documentary photograph for scene ${sceneIndex + 1}. ` +
    'Vietnamese angler at a fishing pond with rod and float. Midday natural light. Eye-level composition. ' +
    'Realistic colors, no text or logos on the image.'
  )
}