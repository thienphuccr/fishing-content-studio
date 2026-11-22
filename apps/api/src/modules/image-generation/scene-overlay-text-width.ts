/** Ước lượng chiều ngang drawtext (Arial) — tránh offset cố định theo length cho tiếng Việt. */
export function estimateDrawtextWidthPx(text: string, fontSize: number) {
  let width = 0
  for (const ch of text) {
    if (ch === ' ') width += fontSize * 0.28
    else if (/[iIlj1\.!,;:'|]/.test(ch)) width += fontSize * 0.22
    else if (/[mwMWĐđ%@]/.test(ch)) width += fontSize * 0.68
    else if (/[A-ZÀÁẠẢÃÂẦẤẬẨẪĂẰẮẶẲẴÊÈÉẸẺẼÌÍỊỈĨÒÓỌỎÕÔỒỐỘỔỖƠỜỚỢỞỠÙÚỤỦŨƯỪỨỰỬỮỲÝỴỶỸ]/.test(ch)) {
      width += fontSize * 0.62
    } else width += fontSize * 0.54
  }
  return Math.round(width)
}