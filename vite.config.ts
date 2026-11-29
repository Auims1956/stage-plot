import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), viteSingleFile()],
  server: {
    host: '127.0.0.1',
    port: 4737,
    strictPort: true,
    proxy: { '/v1': 'http://127.0.0.1:8787' },
  },
  preview: { host: '127.0.0.1', port: 4737, strictPort: true },
  build: {
    outDir: 'release',
    emptyOutDir: true,
  },
})
