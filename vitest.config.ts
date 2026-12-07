import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// Solo para tests: la app la compila Next.js.
export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    hookTimeout: 30_000,
  },
})
