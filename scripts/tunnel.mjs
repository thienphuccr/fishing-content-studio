import { config } from 'dotenv'
import ngrok from '@ngrok/ngrok'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
config({ path: resolve(root, '.env') })

const token = process.env.NGROK_AUTHTOKEN?.trim()
if (!token) {
  console.error(`
Thiếu NGROK_AUTHTOKEN.

1. Tạo tài khoản miễn phí: https://dashboard.ngrok.com/signup
2. Copy token: https://dashboard.ngrok.com/get-started/your-authtoken
3. Thêm vào file .env:

NGROK_AUTHTOKEN="token-cua-ban"

Sau đó chạy lại: npm run tunnel
`)
  process.exit(1)
}

const preferred = Number(process.env.WEB_PORT ?? 5173)

async function isUp(port) {
  try {
    const response = await fetch(`http://127.0.0.1:${port}`, { redirect: 'manual' })
    return response.ok || response.status === 404 || response.status === 302
  } catch {
    return false
  }
}

async function waitForVite() {
  const candidates = [...new Set([preferred, 5173, 5174, 5175])]
  for (let attempt = 0; attempt < 40; attempt += 1) {
    for (const port of candidates) {
      if (await isUp(port)) return port
    }
    await new Promise((resolveWait) => setTimeout(resolveWait, 500))
  }
  throw new Error(
    `Không thấy Vite trên cổng ${candidates.join(', ')}. Chạy npm run dev trước, rồi npm run tunnel.`,
  )
}

const port = await waitForVite()
const listener = await ngrok.forward({
  addr: `127.0.0.1:${port}`,
  authtoken: token,
  request_header_add: ['ngrok-skip-browser-warning:69420'],
})

const url = listener.url()
console.log('')
console.log(`Local  http://localhost:${port}`)
console.log(`Remote ${url}`)
console.log('')
console.log('Mở URL Remote trên điện thoại / máy khác. Giữ cửa sổ này mở khi đang dùng.')
console.log('Gói miễn phí của ngrok có trang cảnh báo — bấm Visit Site lần đầu.')
console.log('Ctrl+C để đóng tunnel.')
console.log('')

const keepAlive = setInterval(() => {}, 60_000)

const stop = async () => {
  clearInterval(keepAlive)
  await ngrok.disconnect()
  process.exit(0)
}

process.on('SIGINT', () => void stop())
process.on('SIGTERM', () => void stop())
await new Promise(() => {})
