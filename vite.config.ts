import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      // During local dev, run `vercel dev` instead for /api to work.
      // This proxy is a fallback placeholder and can be removed if using vercel dev.
    }
  }
})
