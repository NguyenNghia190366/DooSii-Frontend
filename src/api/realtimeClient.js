import { HubConnectionBuilder, LogLevel } from '@microsoft/signalr';
import { tokenStorage } from './tokenStorage.js';
import { axiosClient } from './axiosClient.js';
import { createRealtimeSession } from '../lib/realtimeSession.js';

export function startRealtime(userId) {
  const base = (import.meta.env?.VITE_SIGNALR_BASE_URL || '/hubs').replace(/\/$/, '');
  return createRealtimeSession({
    userId, storage: tokenStorage, auth: axiosClient.sessionRefresh,
    createConnection: (name, accessTokenFactory) => new HubConnectionBuilder()
      .withUrl(`${base}/${name}`, { accessTokenFactory, withCredentials: false })
      .withAutomaticReconnect([0, 2000, 10000, 30000])
      // Never log URLs containing access_token or payload content to the console.
      .configureLogging(LogLevel.None)
      .build(),
  });
}
