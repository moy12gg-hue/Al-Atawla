import type { User } from 'firebase/auth';

export type WaConnectionState =
  | 'disconnected'
  | 'connecting'
  | 'qr'
  | 'connected'
  | 'stopped_error';

export type WaErrorReason =
  | 'connectionReplaced'
  | 'badSession'
  | 'loggedOut'
  | 'certificateExpired'
  | 'maxRetries'
  | 'multideviceMismatch'
  | 'forbidden'
  | 'unknown'
  | null;

export interface WaMessageLog {
  id: string;
  campaignId?: string;
  phone: string;
  name?: string;
  text: string;
  status: 'sent' | 'failed';
  error?: string;
  templateName?: string;
  source: 'campaign' | 'single' | 'order_update';
  timestamp: string;
}

export interface WaRecipient {
  phone: string;
  name?: string;
  ref?: string;
  total?: string;
}

export interface WaCampaignState {
  id: string | null;
  status: 'idle' | 'running' | 'paused' | 'completed' | 'cancelled';
  templateName: string;
  total: number;
  processed: number;
  sent: number;
  failed: number;
  currentPhone: string | null;
  currentName: string | null;
  delayMs: number;
  startedAt: string | null;
  finishedAt: string | null;
  lastError: string | null;
}

export interface WaStatusSnapshot {
  state: WaConnectionState;
  qrDataUrl: string | null;
  systemPhone: string | null;
  connectedAt: string | null;
  reconnectAttempts: number;
  maxReconnectAttempts: number;
  errorReason: WaErrorReason;
  errorMessageAr: string | null;
  hasSavedSession: boolean;
  campaign: WaCampaignState;
  logCount: number;
  failedCount: number;
}

async function authedFetch<T>(
  user: User,
  url: string,
  options: RequestInit = {}
): Promise<T> {
  const token = await user.getIdToken();
  const headers = new Headers(options.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, { ...options, headers });
  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : null;

  if (!res.ok) {
    const serverMsg =
      data && typeof data === 'object' && 'message' in data && typeof data.message === 'string'
        ? data.message
        : `HTTP ${res.status}`;
    throw new Error(serverMsg);
  }
  return data as T;
}

export const whatsappApi = {
  getStatus: (user: User) => authedFetch<WaStatusSnapshot>(user, '/api/whatsapp/status'),

  connect: (user: User, resetSession = false) =>
    authedFetch<WaStatusSnapshot>(user, '/api/whatsapp/connect', {
      method: 'POST',
      body: JSON.stringify({ resetSession }),
    }),

  disconnect: (user: User, logout = false) =>
    authedFetch<WaStatusSnapshot>(user, '/api/whatsapp/disconnect', {
      method: 'POST',
      body: JSON.stringify({ logout }),
    }),

  sendSingle: (
    user: User,
    payload: {
      phone: string;
      name?: string;
      text: string;
      templateName?: string;
      source?: 'single' | 'order_update';
    }
  ) =>
    authedFetch<{ log: WaMessageLog; message: string }>(user, '/api/whatsapp/send', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  startCampaign: (
    user: User,
    payload: {
      recipients: WaRecipient[];
      messageTemplate: string;
      templateName?: string;
      delayMs?: number;
    }
  ) =>
    authedFetch<{ campaign: WaCampaignState }>(user, '/api/whatsapp/campaign/start', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  pauseCampaign: (user: User) =>
    authedFetch<{ campaign: WaCampaignState }>(user, '/api/whatsapp/campaign/pause', {
      method: 'POST',
    }),

  resumeCampaign: (user: User) =>
    authedFetch<{ campaign: WaCampaignState }>(user, '/api/whatsapp/campaign/resume', {
      method: 'POST',
    }),

  cancelCampaign: (user: User) =>
    authedFetch<{ campaign: WaCampaignState }>(user, '/api/whatsapp/campaign/cancel', {
      method: 'POST',
    }),

  retryFailed: (user: User, delayMs?: number) =>
    authedFetch<{ campaign: WaCampaignState }>(user, '/api/whatsapp/campaign/retry-failed', {
      method: 'POST',
      body: JSON.stringify({ delayMs }),
    }),

  getLogs: (user: User, limit = 150) =>
    authedFetch<{ logs: WaMessageLog[] }>(
      user,
      `/api/whatsapp/logs?limit=${encodeURIComponent(String(limit))}`
    ),

  clearLogs: (user: User) =>
    authedFetch<{ ok: boolean }>(user, '/api/whatsapp/logs', {
      method: 'DELETE',
    }),
};
