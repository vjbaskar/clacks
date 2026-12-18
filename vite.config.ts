import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { notesArchivePlugin } from './server/notes-plugin'

function githubHeaders(proxyReq: {
  getHeader: (name: string) => unknown
  removeHeader: (name: string) => void
  setHeader: (name: string, value: string) => void
}) {
  const token = proxyReq.getHeader('x-github-token')
  proxyReq.removeHeader('x-github-token')
  proxyReq.setHeader('User-Agent', 'clack')
  proxyReq.setHeader('Accept', 'application/vnd.github+json')
  proxyReq.setHeader('X-GitHub-Api-Version', '2022-11-28')
  if (typeof token === 'string' && token.trim()) {
    proxyReq.setHeader('Authorization', `Bearer ${token.trim()}`)
  }
}

export default defineConfig({
  plugins: [react(), notesArchivePlugin()],
  server: {
    port: 5173,
    proxy: {
      '/gh': {
        target: 'https://api.github.com',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/gh/, ''),
        configure: (proxy) => {
          const server = proxy as unknown as {
            on: (event: 'proxyReq', listener: typeof githubHeaders) => void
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
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
})
