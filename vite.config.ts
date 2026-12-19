import type { IncomingMessage } from 'node:http'
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { notesArchivePlugin } from './server/notes-plugin'

function githubHeaders(proxyReq: {
  getHeader: (name: string) => unknown
  removeHeader: (name: string) => void
  setHeader: (name: string, value: string) => void
}, req: IncomingMessage) {
  const headerToken = proxyReq.getHeader('x-github-token')
  proxyReq.removeHeader('x-github-token')
  const token = typeof headerToken === 'string' ? headerToken.trim() : ''
  const accept = req.headers.accept || ''
  proxyReq.setHeader('User-Agent', 'clacks')
  proxyReq.setHeader('Accept', accept.includes('application/vnd.github.raw') ? 'application/vnd.github.raw' : 'application/vnd.github+json')
  proxyReq.setHeader('X-GitHub-Api-Version', '2022-11-28')
  if (token) proxyReq.setHeader('Authorization', `Bearer ${token}`)
}

export default defineConfig({
  plugins: [react(), notesArchivePlugin()],
  server: {
    host: true,
    port: 5173,
    strictPort: true,
    allowedHosts: true,
    proxy: {
      '/gh': {
        target: 'https://api.github.com',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/gh/, ''),
        configure: (proxy) => {
          const server = proxy as unknown as {
            on: (event: 'proxyReq', listener: (proxyReq: Parameters<typeof githubHeaders>[0], req: IncomingMessage) => void) => void
          }
          server.on('proxyReq', githubHeaders)
        },
      },
      '/raw': {
        target: 'https://raw.githubusercontent.com',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/raw/, ''),
      },
      '/ollama': {
        target: 'http://127.0.0.1:11434',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/ollama/, ''),
      },
    },
  },
  preview: {
    host: true,
    port: 5173,
    strictPort: true,
    allowedHosts: true,
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
})
