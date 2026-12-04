import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const { VITE_API_PROXY_TARGET = 'http://localhost:4000' } = loadEnv(
    mode,
    process.cwd(),
    '',
  );

  return {
    plugins: [react()],
    server: {
      port: 5173,
      host: true,
      proxy: {
        '/api': {
          target: VITE_API_PROXY_TARGET,
          changeOrigin: true,
        },
        '/uploads': {
          target: VITE_API_PROXY_TARGET,
          changeOrigin: true,
        },
      },
    },
    test: { environment: 'node', include: ['tests/**/*.test.js'] },
  };
});
