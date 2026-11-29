import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    testTimeout: 30000,
    hookTimeout: 60000,
    coverage: {
      provider: 'v8',
      include: ['src/**/*.js'],
      // server.js solo arranca el proceso (listen); su lógica está en app.js y dependencias.js, que sí se prueban.
      exclude: ['src/server.js'],
      reporter: ['text', 'html', 'json-summary'],
      thresholds: { lines: 85 },
    },
  },
})
