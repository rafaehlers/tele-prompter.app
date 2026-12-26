import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  // Evita que o Vite recarregue a página ao descobrir a dependência do worker.
  optimizeDeps: { include: ['@mediapipe/tasks-vision'] },
})
