import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ mode }) => {
  // En desarrollo, todo /api va al backend Express (puerto 3000). Así el navegador habla con un solo
  // origen y la cookie de sesión funciona igual que en producción, donde el backend sirve el frontend.
  // Las integraciones (Resend y Google Calendar + Meet) viven solo en el backend: el navegador nunca ve sus claves.
  const env = loadEnv(mode, process.cwd(), '')
  const backend = env.VITE_BACKEND_URL || 'http://localhost:3000'

  return {
    plugins: [react()],
    server: {
      proxy: {
        '/api': { target: backend, changeOrigin: true },
      },
    },
    test: {
      environment: 'jsdom',
      globals: true,
      setupFiles: './src/setupTests.js',
      // El backend tiene su propia suite (backend/vitest.config.js).
      exclude: ['backend/**', 'node_modules/**', 'dist/**'],
      coverage: {
        include: ['src/**/*.{js,jsx}'],
        exclude: ['src/main.jsx', 'src/**/__tests__/**', 'src/setupTests.js'],
        reporter: ['text', 'html', 'json-summary'],
        thresholds: { lines: 85 },
      },
    },
  }
})
