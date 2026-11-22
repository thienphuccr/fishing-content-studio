import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import path from 'node:path'
import { loadEnv } from 'vite'
import { defineConfig } from 'vitest/config'

const repoRoot = path.resolve(import.meta.dirname, '../..')

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, repoRoot, '')
  const apiPort = Number(env.PORT || process.env.PORT || 3001)
  const webPort = Number(env.WEB_PORT || process.env.WEB_PORT || 5173)

  return {
  plugins: [react(), tailwindcss()],
  envDir: repoRoot,
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, 'src'),
    },
  },
  server: {
    host: true,
    port: webPort,
    strictPort: true,
    allowedHosts: true,
    // Pin HMR to localhost so a phone on ngrok does not wait on :5174 / LAN IP.
    hmr: { host: 'localhost' },
    proxy: {
      '/api': {
        target: `http://localhost:${apiPort}`,
        changeOrigin: true,
      },
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
  }
})
