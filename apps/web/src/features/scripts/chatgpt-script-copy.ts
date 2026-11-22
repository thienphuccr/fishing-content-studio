import type { Script, ScriptScene } from '@/types/api'

export const CHATGPT_IMAGE_GENERATION_INSTRUCTION = `Tạo bộ ảnh Fishing Lab từ kịch bản dưới đây:
- Đúng 1 ảnh PNG độc lập cho mỗi cảnh và 1 ảnh bìa PNG riêng.
- Dọc 9:16, ưu tiên 1080×1920 hoặc kích thước tương đương được hỗ trợ.
- Photorealistic, hình ảnh chân thực và sắc nét.
- Mỗi cảnh có hình minh họa thực sự khác nhau, đúng hành động và nội dung.
- Giữ đồng nhất bối cảnh, nhân vật và thiết bị khi cần.
- Không tạo ảnh ghép hoặc cắt ảnh ghép thành nhiều cảnh.
- Mỗi ảnh cảnh có số cảnh trong vòng tròn vàng, tiêu đề tiếng Việt trắng/vàng trên nền đen bo góc phía trên và chú thích ngắn phía dưới.
- Chữ rõ ràng, đúng chính tả.
- Ảnh bìa có tiêu đề nổi bật, hấp dẫn, đúng chủ đề.
- Đặt tên scene_01.png, scene_02.png... và cover.png.
- Không tự thay đổi số lượng cảnh, nội dung kỹ thuật hoặc lời thoại.
- Kiểm tra sự nhất quán và tính hợp lý của hình minh họa trước khi tạo.
- Nếu có điểm kỹ thuật mâu thuẫn hoặc thiếu thông tin quan trọng, chỉ rõ trước khi tạo; nếu đầy đủ thì tiến hành.`

function sceneFileName(index: number) {
  return `scene_${String(index + 1).padStart(2, '0')}.png`
}

function optionalBlock(label: string, value: string | null | undefined): string {
  const text = value?.trim() ?? ''
  if (!text) return ''
  return `${label}:\n${text}\n`
}

function formatSceneBlock(scene: ScriptScene, index: number): string {
  const lines = [
    `--- Cảnh ${String(index + 1).padStart(2, '0')} (${sceneFileName(index)}) ---`,
    `Thời lượng (giây): ${scene.duration}`,
    optionalBlock('Lời thoại (narration)', scene.narration),
    optionalBlock('Tiêu đề trên ảnh (screenText)', scene.screenText),
    optionalBlock('Mô tả hình / sceneVisual', scene.visualDescription),
    optionalBlock('imagePromptEn', scene.imagePromptEn),
  ].filter(Boolean)
  return lines.join('\n')
}

export type ChatGptScriptCopyInput = Pick<
  Script,
  'title' | 'hook' | 'caption' | 'hashtags'
> & {
  scenes: ScriptScene[]
}

/** Pure formatter — dùng dữ liệu API, không đọc DOM. */
export function formatScriptForChatGptCopy(script: ChatGptScriptCopyInput): string {
  const scenes = [...script.scenes].sort((a, b) => a.sceneOrder - b.sceneOrder)
  const parts: string[] = [CHATGPT_IMAGE_GENERATION_INSTRUCTION, '', '=== KỊCH BẢN ===', '']

  parts.push(optionalBlock('Tiêu đề video', script.title).trimEnd())
  if (script.hook?.trim()) {
    parts.push(optionalBlock('Hook', script.hook).trimEnd())
  }

  if (script.caption?.trim() || (script.hashtags?.length ?? 0) > 0) {
    parts.push('', '--- TikTok ---')
    if (script.caption?.trim()) parts.push(optionalBlock('Caption', script.caption).trimEnd())
    if (script.hashtags?.length) {
      parts.push(`Hashtag: ${script.hashtags.join(' ')}`)
    }
  }

  parts.push('', `--- Các cảnh (${scenes.length}) ---`, '')
  for (let i = 0; i < scenes.length; i++) {
    parts.push(formatSceneBlock(scenes[i]!, i))
    if (i < scenes.length - 1) parts.push('')
  }

  parts.push('', '--- Ảnh bìa (cover.png) ---', `Tiêu đề gợi ý: ${script.title.trim()}`)

  return parts.join('\n').trimEnd() + '\n'
}

export async function copyTextToClipboard(text: string): Promise<void> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text)
    return
  }
  if (typeof document === 'undefined') {
    throw new Error('Clipboard không khả dụng trong môi trường này.')
  }
  const textarea = document.createElement('textarea')
  textarea.value = text
  textarea.setAttribute('readonly', '')
  textarea.style.position = 'fixed'
  textarea.style.left = '-9999px'
  document.body.appendChild(textarea)
  textarea.select()
  const ok = document.execCommand('copy')
  document.body.removeChild(textarea)
  if (!ok) throw new Error('Trình duyệt không cho phép sao chép.')
}