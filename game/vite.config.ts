import { defineConfig } from 'vite'

export default defineConfig({
  server: { port: 5188, strictPort: true },
  build: { chunkSizeWarningLimit: 2000, rollupOptions: { input: ['index.html', 'results.html'] } },
})
