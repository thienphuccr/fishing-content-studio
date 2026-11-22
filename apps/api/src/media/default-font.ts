import fs from 'node:fs'

export function defaultFontFile() {
  if (process.platform === 'win32') return 'C\\:/Windows/Fonts/arial.ttf'
  if (fs.existsSync('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf')) {
    return '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
  }
  return ''
}