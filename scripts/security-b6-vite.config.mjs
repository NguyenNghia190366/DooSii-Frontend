// Dedicated test launcher; does not modify the normal Vite config or .env files.
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
process.env.VITE_API_BASE_URL = '/api';
process.env.VITE_SIGNALR_BASE_URL = '/hubs';
const proxy = () => ({
  target: 'http://127.0.0.1:5286', ws: true, changeOrigin: false,
  configure(server) {
    const headers = req => {
      req.setHeader('host', 'api.security-b6.doosii.vn');
      req.setHeader('x-forwarded-for', '198.51.100.24');
      req.setHeader('x-forwarded-proto', 'https');
    };
    server.on('proxyReq', headers); server.on('proxyReqWs', headers);
  },
});
export default defineConfig({ plugins: [react()], server: { host: '127.0.0.1', port: 5386, strictPort: true,
  proxy: { '/api': proxy(), '/hubs': proxy(), '/__security-b6': proxy() } } });
