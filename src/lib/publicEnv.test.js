import test from 'node:test';
import assert from 'node:assert/strict';
import { assertPublicEnv, assertProductionPublicEnv } from './publicEnv.js';

test('public API and map URLs remain allowed while backend-only secrets are not exported', () => {
  assert.doesNotThrow(() => assertPublicEnv({ VITE_API_BASE_URL: '/api', VITE_SIGNALR_BASE_URL: '/hubs', VITE_OSRM_URL: '', VITE_GEOCODING_URL: '', VITE_GOOGLE_CLIENT_ID: 'public-client', PayOS__ApiKey: 'server-only' }));
});

test('production accepts same-origin routes and explicitly configured HTTPS public services', () => {
  assert.doesNotThrow(() => assertProductionPublicEnv({ VITE_API_BASE_URL: '/api', VITE_SIGNALR_BASE_URL: '/hubs' }));
  assert.doesNotThrow(() => assertProductionPublicEnv({ VITE_API_BASE_URL: 'https://api.doosii.vn/api', VITE_SIGNALR_BASE_URL: 'https://api.doosii.vn/hubs', VITE_GEOCODING_URL: 'https://geocoding.doosii.vn/api', VITE_OSRM_URL: 'https://routing.doosii.vn' }));
});

test('production rejects local/insecure/provider-secret URLs without printing URL values', () => {
  for (const url of ['http://api.doosii.vn/api','https://localhost:7117/api','https://127.0.0.1/api','https://[::1]/api','//api.doosii.vn/api','/api-other','https://frontend.example.invalid/api','https://secret:password@api.doosii.vn/api','https://api.doosii.vn/api?secret=SYNTHETIC','https://api.doosii.vn/api#SYNTHETIC']) {
    assert.throws(() => assertProductionPublicEnv({ VITE_API_BASE_URL: url }), error => error.message.includes('VITE_API_BASE_URL') && !error.message.includes(url) && !error.message.includes('SYNTHETIC'));
  }
});
test('private frontend names are rejected without logging the secret, including empty or mixed-case names', () => {
  for (const name of ['VITE_JWT_SECRET','VITE_PAYOS_CLIENT_ID','VITE_CLOUDINARY_API_SECRET','VITE_SMTP_PASSWORD','VITE_DB_CONNECTION_STRING','VITE_ACCESS_TOKEN','VITE_PICKUP_CODE_PEPPER','vite_private_key']) {
    for (const value of ['', 'SYNTHETIC_NEVER_LOG_THIS']) {
      assert.throws(() => assertPublicEnv({ [name]: value }), error => error.message.includes(name) && !error.message.includes('SYNTHETIC_NEVER_LOG_THIS'));
    }
  }
});
