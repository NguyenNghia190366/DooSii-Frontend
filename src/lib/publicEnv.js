// Vite embeds VITE_* values in public client code. Report names only, never values.
export function assertPublicEnv(environment) {
  const privateNames = Object.keys(environment).filter(key => /^VITE_/i.test(key) && /(?:SECRET|PASSWORD|CHECKSUM|PRIVATE_KEY|CONNECTION_STRING|API_KEY|ACCESS_TOKEN|REFRESH_TOKEN|CODE_PEPPER|JWT_SIGNING_KEY|PAYOS)/i.test(key));
  if (privateNames.length) throw new Error(`Private server configuration cannot use VITE_*: ${privateNames.sort().join(', ')}`);
}

export function assertProductionPublicEnv(environment) {
  assertPublicEnv(environment);
  for (const [key, relative] of [['VITE_API_BASE_URL', '/api'], ['VITE_SIGNALR_BASE_URL', '/hubs'], ['VITE_GEOCODING_URL', null], ['VITE_OSRM_URL', null]]) {
    const value = environment[key];
    if (!value || value === relative) continue;
    let url;
    try { url = new URL(value); } catch { throw new Error(`Invalid production public URL: ${key}`); }
    if (url.protocol !== 'https:' || url.username || url.password || url.hash || (relative && url.search) || !url.hostname.includes('.') || /^(localhost|127\.)/i.test(url.hostname) || /\.(invalid|localhost|local|test|example)$/i.test(url.hostname) || /(^|\.)example\.com$/i.test(url.hostname) || /^\[|^[\d.]+$/.test(url.hostname)) {
      throw new Error(`Production public URL must use HTTPS and a configured domain: ${key}`);
    }
  }
}
