/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Built assets are served by the FastAPI backend from review-analyzer/web
// at the /static/ prefix (see app.py's StaticFiles mount), so the base must
// match or hashed asset URLs in the emitted index.html will 404.
export default defineConfig({
  base: '/static/',
  plugins: [react()],
  build: {
    outDir: '../web',
    emptyOutDir: true,
  },
  test: {
    environment: 'jsdom',
    setupFiles: './src/test/setup.ts',
    globals: true,
  },
})
