import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { assertPublicEnv, assertProductionPublicEnv } from './src/lib/publicEnv.js'

// https://vite.dev/config/
export default defineConfig(({ mode, command }) => {
  const env = loadEnv(mode, process.cwd(), '');
  assertPublicEnv(env);
  if (command === 'build') assertProductionPublicEnv(env);
  return {
    plugins: [react()],
    server: {
      proxy: {
        '/api': {
          target: env.BACKEND_PROXY_TARGET || 'https://localhost:7117',
          changeOrigin: true,
          secure: false,
        },
        '/hubs': {
          target: env.BACKEND_PROXY_TARGET || 'https://localhost:7117',
          changeOrigin: true,
          secure: false,
          ws: true,
        },
        '/photon/api': {
          target: 'https://photon.komoot.io',
          changeOrigin: true,
          rewrite: path => path.replace(/^\/photon/, ''),
        },
      },
    },
  };
})
