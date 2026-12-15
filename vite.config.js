import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
export default defineConfig({
  plugins: [react()],
  server: {
    fs: {deny:['**/data/**','**/*.sqlite*','**/server/**','**/.env*','**/*.{crt,pem}','**/.git/**']},
    proxy: { '/api': 'http://127.0.0.1:' + (process.env.PORT || 3176) }
  }
})
